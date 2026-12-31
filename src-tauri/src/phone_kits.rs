//! Kits waiting for the phones (docs/PHONE-SYNC.md, "Kits for the phone").
//!
//! "Send to phone" on a Launch Kit queues a copy of its shorts and its
//! caption texts here: `<config dir>/phone-inbox/kits/index.json` plus one
//! folder of files per kit. The desktop never calls a phone: each paired
//! phone lists what waits for it at its next sync (`/v1/kits`), reads the
//! files in chunks (`/v1/kits/chunk`, each one an ordinary sealed answer,
//! so every byte is authenticated) and says when it has them all
//! (`/v1/kits/ack`). A kit goes once every phone it was queued for has it,
//! or after `KIT_TTL_MS`.
//!
//! A file's path is always rebuilt from the kit id and the file index: no
//! name from the index file or from a phone ever names a path.

use crate::error::app_err;
use base64::engine::general_purpose::URL_SAFE_NO_PAD as B64;
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

// ---- Limits (paired with mobile/src/lib/kits.ts) ----

/// Kits waiting at once; a newer one pushes the oldest out.
pub const MAX_KITS_WAITING: usize = 10;
/// Shorts in one kit.
pub const MAX_KIT_FILES: usize = 12;
/// One short (a 60 s 1080 × 1920 H.264 clip is around 30 MB).
pub const MAX_KIT_FILE_BYTES: u64 = 200 * 1024 * 1024;
/// Everything waiting, all kits together.
pub const MAX_KITS_BYTES: u64 = 1024 * 1024 * 1024;
/// One caption.
pub const MAX_CAPTION_CHARS: usize = 2200;
/// A kit's title and a short's name.
pub const MAX_KIT_NAME_CHARS: usize = 120;
/// Bytes of a file in one answer: the upload chunk size, the other way.
pub const KIT_CHUNK_BYTES: usize = crate::phone_inbox::MAX_CHUNK_BYTES;
/// A kit no phone fetched is dropped after a week.
pub const KIT_TTL_MS: i64 = 7 * 24 * 3600 * 1000;

const KIT_EXT: &str = "mp4";

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

fn clip_line(s: &str, max: usize) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(max).collect()
}

fn clip_text(s: &str, max: usize) -> String {
    s.trim().chars().filter(|c| *c == '\n' || !c.is_control()).take(max).collect()
}

/// A kit id: 16 lower-case hex digits (made here, checked when it comes back).
fn valid_kit_id(s: &str) -> bool {
    s.len() == 16 && s.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KitCaptions {
    #[serde(default)]
    pub announce: String,
    #[serde(default)]
    pub teaser: String,
    #[serde(default)]
    pub release_day: String,
}

impl KitCaptions {
    /// Trimmed and capped: what is stored and sent.
    pub fn clean(&self) -> KitCaptions {
        KitCaptions {
            announce: clip_text(&self.announce, MAX_CAPTION_CHARS),
            teaser: clip_text(&self.teaser, MAX_CAPTION_CHARS),
            release_day: clip_text(&self.release_day, MAX_CAPTION_CHARS),
        }
    }

    pub fn count(&self) -> usize {
        [&self.announce, &self.teaser, &self.release_day].iter().filter(|s| !s.is_empty()).count()
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KitFile {
    pub index: usize,
    /// Shown on the phone ("Hook"), never a path.
    pub name: String,
    pub size: u64,
    /// Hex SHA-256 of the copy, checked by the phone.
    pub sha256: String,
    #[serde(default)]
    pub duration_ms: Option<u64>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueuedKit {
    pub id: String,
    /// The song it belongs to (`kits::kit_owner`): a newer send replaces it.
    pub song: String,
    pub title: String,
    pub queued_at: i64,
    pub files: Vec<KitFile>,
    pub captions: KitCaptions,
    /// The phones (device ids) that still have to fetch it.
    pub phones: Vec<String>,
}

impl QueuedKit {
    fn bytes(&self) -> u64 {
        self.files.iter().map(|f| f.size).sum()
    }

    /// Only what this module could have written is kept from the index file.
    fn sane(&self) -> bool {
        valid_kit_id(&self.id) && self.files.len() <= MAX_KIT_FILES && self.files.iter().enumerate().all(|(i, f)| f.index == i && f.size <= MAX_KIT_FILE_BYTES)
    }
}

#[derive(Default, Serialize, Deserialize)]
struct IndexFile {
    #[serde(default)]
    kits: Vec<QueuedKit>,
}

/// What "Send to phone" did.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KitSent {
    pub phones: usize,
    pub shorts: usize,
    pub captions: usize,
}

pub type Answer = Result<Value, String>;

pub struct KitQueue {
    root: PathBuf,
    kits: Mutex<Vec<QueuedKit>>,
    /// Taken before `kits` for every write of the index.
    save_lock: Mutex<()>,
}

/// A short's length from its `moov/mvhd` box, when the file has one.
pub fn mp4_duration_ms(path: &Path) -> Option<u64> {
    fn find(f: &mut fs::File, start: u64, end: u64, want: &[u8; 4]) -> Option<(u64, u64)> {
        let mut at = start;
        // A file is a handful of top-level boxes: a bound stops a broken one.
        for _ in 0..4096 {
            if at + 8 > end {
                return None;
            }
            f.seek(SeekFrom::Start(at)).ok()?;
            let mut head = [0u8; 8];
            f.read_exact(&mut head).ok()?;
            let mut size = u32::from_be_bytes([head[0], head[1], head[2], head[3]]) as u64;
            let mut body = at + 8;
            if size == 1 {
                let mut big = [0u8; 8];
                f.read_exact(&mut big).ok()?;
                size = u64::from_be_bytes(big);
                body = at + 16;
            } else if size == 0 {
                size = end - at;
            }
            if size < body - at || at + size > end {
                return None;
            }
            if &head[4..8] == want {
                return Some((body, at + size));
            }
            at += size;
        }
        None
    }
    let mut f = fs::File::open(path).ok()?;
    let len = f.metadata().ok()?.len();
    let (moov, moov_end) = find(&mut f, 0, len, b"moov")?;
    let (mvhd, mvhd_end) = find(&mut f, moov, moov_end, b"mvhd")?;
    f.seek(SeekFrom::Start(mvhd)).ok()?;
    let mut buf = [0u8; 32];
    let have = ((mvhd_end - mvhd) as usize).min(32);
    f.read_exact(&mut buf[..have]).ok()?;
    let (scale, units) = if buf[0] == 1 {
        if have < 32 {
            return None;
        }
        (u32::from_be_bytes([buf[20], buf[21], buf[22], buf[23]]) as u64, u64::from_be_bytes([buf[24], buf[25], buf[26], buf[27], buf[28], buf[29], buf[30], buf[31]]))
    } else {
        if have < 20 {
            return None;
        }
        (u32::from_be_bytes([buf[12], buf[13], buf[14], buf[15]]) as u64, u32::from_be_bytes([buf[16], buf[17], buf[18], buf[19]]) as u64)
    };
    if scale == 0 {
        return None;
    }
    units.checked_mul(1000).map(|ms| ms / scale)
}

/// The shorts in a kit folder: regular `.mp4` files directly in `shorts/`,
/// by name. Nothing is read through a symlinked folder or file.
pub fn kit_shorts(kit_dir: &Path) -> Vec<PathBuf> {
    let dir = kit_dir.join("shorts");
    if crate::kits::is_link(kit_dir) || crate::kits::is_link(&dir) {
        return Vec::new();
    }
    let mut out: Vec<PathBuf> = fs::read_dir(&dir)
        .map(|rd| {
            rd.filter_map(|e| e.ok())
                .map(|e| e.path())
                .filter(|p| p.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case(KIT_EXT)))
                .filter(|p| fs::symlink_metadata(p).map(|m| m.file_type().is_file()).unwrap_or(false))
                .filter(|p| !p.file_name().is_some_and(|n| n.to_string_lossy().starts_with('.')))
                .collect()
        })
        .unwrap_or_default();
    out.sort();
    out
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Copies `src` to a new file at `dest`, returning its length and SHA-256.
/// The source is opened without following a final symlink check race: it is
/// checked as a regular file first, and the copy is what phones ever read.
fn copy_hashed(src: &Path, dest: &Path) -> io::Result<(u64, String)> {
    let meta = fs::symlink_metadata(src)?;
    if !meta.file_type().is_file() {
        return Err(io::Error::other("not a regular file"));
    }
    let mut from = fs::File::open(src)?;
    let mut to = fs::OpenOptions::new().write(true).create_new(true).open(dest)?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 256 * 1024];
    let mut total = 0u64;
    loop {
        let n = from.read(&mut buf)?;
        if n == 0 {
            break;
        }
        total += n as u64;
        if total > MAX_KIT_FILE_BYTES {
            return Err(io::Error::other("too big"));
        }
        hasher.update(&buf[..n]);
        to.write_all(&buf[..n])?;
    }
    to.flush()?;
    Ok((total, hex(&hasher.finalize())))
}

impl KitQueue {
    /// Reads the index (nothing is created until the first send), drops what
    /// expired and removes folders no kit points to.
    pub fn open(root: PathBuf, now: i64) -> KitQueue {
        let kits = fs::read(root.join("index.json"))
            .ok()
            .and_then(|raw| serde_json::from_slice::<IndexFile>(&raw).ok())
            .map(|f| f.kits.into_iter().filter(QueuedKit::sane).collect())
            .unwrap_or_default();
        let queue = KitQueue { root, kits: Mutex::new(kits), save_lock: Mutex::new(()) };
        queue.drop_expired(now);
        queue.sweep_folders();
        queue
    }

    fn kit_dir(&self, id: &str) -> PathBuf {
        self.root.join(id)
    }

    fn file_path(&self, id: &str, index: usize) -> PathBuf {
        self.kit_dir(id).join(format!("{index}.{KIT_EXT}"))
    }

    fn persist(&self) -> Result<(), String> {
        let _writing = lock(&self.save_lock);
        let snapshot = lock(&self.kits).clone();
        fs::create_dir_all(&self.root).map_err(|e| crate::phone_inbox::io_error(&e, "could not create the kits folder"))?;
        let raw = serde_json::to_vec(&IndexFile { kits: snapshot }).map_err(|e| e.to_string())?;
        crate::cover::write_private(&self.root.join("index.json"), &raw).map_err(|e| crate::phone_inbox::io_error(&e, "could not save the kits waiting for the phone"))
    }

    fn remove_dir(&self, id: &str) {
        if valid_kit_id(id) {
            let _ = fs::remove_dir_all(self.kit_dir(id));
        }
    }

    /// Folders in the queue that no kit owns (a send cut short, a dropped kit).
    fn sweep_folders(&self) {
        let known: Vec<String> = lock(&self.kits).iter().map(|k| k.id.clone()).collect();
        let Ok(rd) = fs::read_dir(&self.root) else { return };
        for e in rd.filter_map(|e| e.ok()) {
            let name = e.file_name().to_string_lossy().to_string();
            if valid_kit_id(&name) && !known.contains(&name) && e.file_type().map(|t| t.is_dir()).unwrap_or(false) {
                let _ = fs::remove_dir_all(e.path());
            }
        }
    }

    /// Drops kits older than `KIT_TTL_MS`. True when something went.
    pub fn drop_expired(&self, now: i64) -> bool {
        let gone: Vec<String> = {
            let mut kits = lock(&self.kits);
            let gone = kits.iter().filter(|k| now - k.queued_at > KIT_TTL_MS).map(|k| k.id.clone()).collect::<Vec<_>>();
            kits.retain(|k| !gone.contains(&k.id));
            gone
        };
        if gone.is_empty() {
            return false;
        }
        gone.iter().for_each(|id| self.remove_dir(id));
        let _ = self.persist();
        true
    }

    /// Queues one kit for `phones`: copies `shorts` (regular files, checked
    /// again here) and keeps the captions. A kit already waiting for the
    /// same song is replaced; the oldest kits make room when the queue is
    /// full.
    pub fn queue(&self, song: &str, title: &str, shorts: &[PathBuf], captions: &KitCaptions, phones: Vec<String>, id: String, now: i64) -> Result<KitSent, String> {
        if phones.is_empty() {
            return Err(app_err("phone.noPhones", "No phone is paired with this computer.").into());
        }
        let captions = captions.clean();
        if shorts.is_empty() && captions.count() == 0 {
            return Err(app_err("phone.kitEmpty", "This kit has no shorts and no captions to send yet.").into());
        }
        if shorts.len() > MAX_KIT_FILES {
            return Err(app_err("phone.kitTooBig", format!("A kit sends {MAX_KIT_FILES} shorts at most.")).with("max", MAX_KIT_FILES).into());
        }
        if !valid_kit_id(&id) {
            return Err(app_err("task.failed", "bad kit id").into());
        }
        self.drop_expired(now);
        let dir = self.kit_dir(&id);
        fs::create_dir_all(&dir).map_err(|e| crate::phone_inbox::io_error(&e, "could not create the kits folder"))?;
        let mut files = Vec::new();
        for (index, src) in shorts.iter().enumerate() {
            let dest = self.file_path(&id, index);
            let (size, sha256) = copy_hashed(src, &dest).map_err(|e| {
                self.remove_dir(&id);
                if e.to_string() == "too big" {
                    String::from(app_err("phone.kitTooBig", "One of the shorts is too large to send to a phone."))
                } else {
                    crate::phone_inbox::io_error(&e, "could not copy a short for the phone")
                }
            })?;
            let name = clip_line(&src.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default(), MAX_KIT_NAME_CHARS);
            files.push(KitFile { index, name, size, sha256, duration_ms: mp4_duration_ms(&dest) });
        }
        let kit = QueuedKit { id: id.clone(), song: song.to_string(), title: clip_line(title, MAX_KIT_NAME_CHARS), queued_at: now, files, captions, phones };
        if kit.bytes() > MAX_KITS_BYTES {
            self.remove_dir(&id);
            return Err(app_err("phone.kitTooBig", "These shorts are too large together to send to a phone.").into());
        }
        let sent = KitSent { phones: kit.phones.len(), shorts: kit.files.len(), captions: kit.captions.count() };
        let dropped: Vec<String> = {
            let mut kits = lock(&self.kits);
            let mut dropped: Vec<String> = kits.iter().filter(|k| k.song == kit.song).map(|k| k.id.clone()).collect();
            kits.retain(|k| k.song != kit.song);
            kits.sort_by_key(|k| k.queued_at);
            while !kits.is_empty() && (kits.len() + 1 > MAX_KITS_WAITING || kits.iter().map(QueuedKit::bytes).sum::<u64>() + kit.bytes() > MAX_KITS_BYTES) {
                dropped.push(kits.remove(0).id);
            }
            kits.push(kit);
            dropped
        };
        dropped.iter().for_each(|d| self.remove_dir(d));
        if let Err(e) = self.persist() {
            lock(&self.kits).retain(|k| k.id != id);
            self.remove_dir(&id);
            return Err(e);
        }
        Ok(sent)
    }

    /// `/v1/kits`: what waits for this phone, oldest first.
    pub fn list_for(&self, device_id: &str, now: i64) -> Value {
        self.drop_expired(now);
        let kits = lock(&self.kits);
        let list: Vec<Value> = kits
            .iter()
            .filter(|k| k.phones.iter().any(|p| p == device_id))
            .map(|k| {
                json!({
                    "id": k.id,
                    "song": k.song,
                    "title": k.title,
                    "queuedAt": k.queued_at,
                    "captions": k.captions,
                    "files": k.files.iter().map(|f| json!({ "index": f.index, "name": f.name, "size": f.size, "sha256": f.sha256, "durationMs": f.duration_ms })).collect::<Vec<_>>(),
                })
            })
            .collect();
        json!({ "kits": list })
    }

    /// `/v1/kits/chunk`: up to `KIT_CHUNK_BYTES` of one file at `offset`.
    pub fn chunk(&self, device_id: &str, body: &Value) -> Answer {
        let id = body.get("kitId").and_then(Value::as_str).filter(|s| valid_kit_id(s)).ok_or("bad request")?;
        let index = body.get("fileIndex").and_then(Value::as_u64).ok_or("bad request")? as usize;
        let offset = body.get("offset").and_then(Value::as_u64).ok_or("bad request")?;
        let size = {
            let kits = lock(&self.kits);
            let kit = kits.iter().find(|k| k.id == id && k.phones.iter().any(|p| p == device_id)).ok_or("unknown kit")?;
            kit.files.get(index).filter(|f| f.index == index).ok_or("unknown kit")?.size
        };
        if offset > size {
            return Err("bad request".to_string());
        }
        let path = self.file_path(id, index);
        // The copy made at send time: a regular file of the recorded length, or nothing.
        let meta = fs::symlink_metadata(&path).map_err(|_| "unknown kit".to_string())?;
        if !meta.file_type().is_file() || meta.len() != size {
            return Err("unknown kit".to_string());
        }
        let want = ((size - offset) as usize).min(KIT_CHUNK_BYTES);
        let mut buf = vec![0u8; want];
        let mut f = fs::File::open(&path).map_err(|_| "unknown kit".to_string())?;
        f.seek(SeekFrom::Start(offset)).map_err(|_| "unknown kit".to_string())?;
        f.read_exact(&mut buf).map_err(|_| "unknown kit".to_string())?;
        Ok(json!({ "data": B64.encode(&buf), "offset": offset + want as u64, "size": size }))
    }

    /// `/v1/kits/ack`: this phone has the kit. It goes once every phone has it.
    pub fn ack(&self, device_id: &str, body: &Value) -> Answer {
        let id = body.get("kitId").and_then(Value::as_str).filter(|s| valid_kit_id(s)).ok_or("bad request")?;
        let emptied = {
            let mut kits = lock(&self.kits);
            // Acknowledged before (the answer was lost), or dropped: fine either way.
            let Some(pos) = kits.iter().position(|k| k.id == id && k.phones.iter().any(|p| p == device_id)) else { return Ok(json!({})) };
            kits[pos].phones.retain(|p| p != device_id);
            if kits[pos].phones.is_empty() {
                kits.remove(pos);
                true
            } else {
                false
            }
        };
        if emptied {
            self.remove_dir(id);
        }
        self.persist()?;
        Ok(json!({}))
    }

    /// A phone was forgotten: nothing waits for it any more.
    pub fn forget_phone(&self, device_id: &str) {
        let gone: Vec<String> = {
            let mut kits = lock(&self.kits);
            if !kits.iter().any(|k| k.phones.iter().any(|p| p == device_id)) {
                return;
            }
            kits.iter_mut().for_each(|k| k.phones.retain(|p| p != device_id));
            let gone = kits.iter().filter(|k| k.phones.is_empty()).map(|k| k.id.clone()).collect::<Vec<_>>();
            kits.retain(|k| !k.phones.is_empty());
            gone
        };
        gone.iter().for_each(|id| self.remove_dir(id));
        let _ = self.persist();
    }

    #[cfg(test)]
    fn waiting(&self) -> Vec<QueuedKit> {
        lock(&self.kits).clone()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Dir(PathBuf);
    impl Drop for Dir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn temp(name: &str) -> Dir {
        let dir = std::env::temp_dir().join(format!("hivo-kits-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Dir(dir)
    }

    fn id(n: u8) -> String {
        format!("{:016x}", n as u64)
    }

    fn short(dir: &Path, name: &str, bytes: &[u8]) -> PathBuf {
        let kit = dir.join("kit").join("shorts");
        fs::create_dir_all(&kit).unwrap();
        let p = kit.join(name);
        fs::write(&p, bytes).unwrap();
        p
    }

    fn caps(a: &str) -> KitCaptions {
        KitCaptions { announce: a.to_string(), ..Default::default() }
    }

    fn code(e: String) -> String {
        serde_json::from_str::<Value>(&e).map(|v| v["code"].as_str().unwrap_or("").to_string()).unwrap_or(e)
    }

    #[test]
    fn a_kit_is_queued_listed_for_its_phones_read_in_chunks_and_acknowledged() {
        let d = temp("flow");
        let q = KitQueue::open(d.0.join("q"), 0);
        let bytes: Vec<u8> = (0..(KIT_CHUNK_BYTES + 1000)).map(|i| (i % 251) as u8).collect();
        let a = short(&d.0, "Hook.mp4", &bytes);
        let sent = q.queue("song-a", "Velvet  Bloom", &[a.clone()], &caps("  Out Friday.  "), vec!["p1".into(), "p2".into()], id(1), 1000).unwrap();
        assert_eq!((sent.phones, sent.shorts, sent.captions), (2, 1, 1));
        assert!(a.exists(), "the kit folder keeps its file: the queue holds a copy");

        // Only the phones it was queued for see it.
        assert_eq!(q.list_for("p3", 2000)["kits"].as_array().unwrap().len(), 0);
        let list = q.list_for("p1", 2000);
        let kit = &list["kits"][0];
        assert_eq!(kit["title"], "Velvet Bloom");
        assert_eq!(kit["captions"]["announce"], "Out Friday.");
        assert_eq!(kit["files"][0]["name"], "Hook");
        assert_eq!(kit["files"][0]["size"], bytes.len() as u64);
        assert_eq!(kit["files"][0]["sha256"], hex(&Sha256::digest(&bytes)));

        // Two chunks, then nothing more.
        let first = q.chunk("p1", &json!({ "kitId": id(1), "fileIndex": 0, "offset": 0 })).unwrap();
        assert_eq!(first["offset"], KIT_CHUNK_BYTES as u64);
        let mut got = B64.decode(first["data"].as_str().unwrap()).unwrap();
        let second = q.chunk("p1", &json!({ "kitId": id(1), "fileIndex": 0, "offset": KIT_CHUNK_BYTES })).unwrap();
        got.extend(B64.decode(second["data"].as_str().unwrap()).unwrap());
        assert_eq!(got, bytes);
        assert_eq!(second["offset"], bytes.len() as u64);
        let end = q.chunk("p1", &json!({ "kitId": id(1), "fileIndex": 0, "offset": bytes.len() })).unwrap();
        assert_eq!(end["data"], "");

        // Bounds, other phones, other ids.
        assert_eq!(q.chunk("p1", &json!({ "kitId": id(1), "fileIndex": 0, "offset": bytes.len() + 1 })).unwrap_err(), "bad request");
        assert_eq!(q.chunk("p1", &json!({ "kitId": id(1), "fileIndex": 1, "offset": 0 })).unwrap_err(), "unknown kit");
        assert_eq!(q.chunk("p3", &json!({ "kitId": id(1), "fileIndex": 0, "offset": 0 })).unwrap_err(), "unknown kit");
        assert_eq!(q.chunk("p1", &json!({ "kitId": "../../etc", "fileIndex": 0, "offset": 0 })).unwrap_err(), "bad request");
        assert_eq!(q.chunk("p1", &json!({ "kitId": id(9), "fileIndex": 0, "offset": 0 })).unwrap_err(), "unknown kit");

        // A stranger's ack changes nothing; each phone's own counts once.
        q.ack("p3", &json!({ "kitId": id(1) })).unwrap();
        assert_eq!(q.waiting()[0].phones, vec!["p1", "p2"]);
        q.ack("p1", &json!({ "kitId": id(1) })).unwrap();
        q.ack("p1", &json!({ "kitId": id(1) })).unwrap();
        assert_eq!(q.list_for("p1", 2000)["kits"].as_array().unwrap().len(), 0);
        assert_eq!(q.list_for("p2", 2000)["kits"].as_array().unwrap().len(), 1);
        q.ack("p2", &json!({ "kitId": id(1) })).unwrap();
        assert!(q.waiting().is_empty());
        assert!(!q.kit_dir(&id(1)).exists(), "the copy goes with the last phone");

        // It survives a restart while it waits.
        q.queue("song-a", "Velvet Bloom", &[a], &caps(""), vec!["p1".into()], id(2), 3000).unwrap();
        let again = KitQueue::open(d.0.join("q"), 4000);
        assert_eq!(again.list_for("p1", 4000)["kits"][0]["id"], id(2));
    }

    #[test]
    fn a_newer_send_replaces_the_song_and_old_kits_make_room_or_expire() {
        let d = temp("replace");
        let q = KitQueue::open(d.0.join("q"), 0);
        let a = short(&d.0, "Hook.mp4", b"one");
        q.queue("song-a", "A", &[a.clone()], &caps(""), vec!["p1".into()], id(1), 1000).unwrap();
        q.queue("song-a", "A", &[a.clone()], &caps("new"), vec!["p1".into()], id(2), 2000).unwrap();
        assert_eq!(q.waiting().iter().map(|k| k.id.clone()).collect::<Vec<_>>(), vec![id(2)]);
        assert!(!q.kit_dir(&id(1)).exists());

        // The oldest kits go when more than MAX_KITS_WAITING wait.
        for n in 0..MAX_KITS_WAITING as u8 {
            q.queue(&format!("song-{n}"), "T", &[], &caps("c"), vec!["p1".into()], id(10 + n), 3000 + n as i64).unwrap();
        }
        let ids: Vec<String> = q.waiting().iter().map(|k| k.id.clone()).collect();
        assert_eq!(ids.len(), MAX_KITS_WAITING);
        assert!(!ids.contains(&id(2)), "the oldest one made room");

        // A week later nothing is left.
        assert!(q.drop_expired(3000 + MAX_KITS_WAITING as i64 + KIT_TTL_MS + 1));
        assert!(q.waiting().is_empty());
        assert_eq!(q.list_for("p1", 0)["kits"].as_array().unwrap().len(), 0);
    }

    #[test]
    fn refuses_nothing_to_send_no_phone_too_many_and_cleans_captions() {
        let d = temp("refuse");
        let q = KitQueue::open(d.0.join("q"), 0);
        let a = short(&d.0, "Hook.mp4", b"one");
        assert_eq!(code(q.queue("s", "T", &[], &caps("  "), vec!["p1".into()], id(1), 0).unwrap_err()), "phone.kitEmpty");
        assert_eq!(code(q.queue("s", "T", &[a.clone()], &caps(""), vec![], id(1), 0).unwrap_err()), "phone.noPhones");
        let many: Vec<PathBuf> = (0..=MAX_KIT_FILES).map(|_| a.clone()).collect();
        assert_eq!(code(q.queue("s", "T", &many, &caps(""), vec!["p1".into()], id(1), 0).unwrap_err()), "phone.kitTooBig");
        assert!(q.waiting().is_empty());
        let long = "x".repeat(MAX_CAPTION_CHARS + 50);
        q.queue("s", "T", &[], &caps(&long), vec!["p1".into()], id(1), 0).unwrap();
        assert_eq!(q.waiting()[0].captions.announce.chars().count(), MAX_CAPTION_CHARS);
        // A missing source fails the send and leaves no folder behind.
        assert!(q.queue("s2", "T", &[d.0.join("gone.mp4")], &caps(""), vec!["p1".into()], id(2), 0).is_err());
        assert!(!q.kit_dir(&id(2)).exists());
        q.forget_phone("p1");
        assert!(q.waiting().is_empty());
    }

    #[cfg(unix)]
    #[test]
    fn nothing_is_read_through_a_symlink() {
        let d = temp("links");
        let q = KitQueue::open(d.0.join("q"), 0);
        let real = short(&d.0, "Hook.mp4", b"real short");
        let secret = d.0.join("secret.txt");
        fs::write(&secret, b"not a short").unwrap();
        let link = d.0.join("kit").join("shorts").join("Leak.mp4");
        std::os::unix::fs::symlink(&secret, &link).unwrap();
        // The listing leaves the link out…
        assert_eq!(kit_shorts(&d.0.join("kit")), vec![real.clone()]);
        // …and a link handed in anyway is refused.
        assert!(q.queue("s", "T", &[link], &caps(""), vec!["p1".into()], id(1), 0).is_err());
        assert!(q.waiting().is_empty());
        // A symlinked shorts folder lists nothing.
        let other = d.0.join("kit2");
        fs::create_dir_all(&other).unwrap();
        std::os::unix::fs::symlink(d.0.join("kit").join("shorts"), other.join("shorts")).unwrap();
        assert!(kit_shorts(&other).is_empty());
        // A copy swapped for a link after the send is not served.
        q.queue("s", "T", &[real], &caps(""), vec!["p1".into()], id(3), 0).unwrap();
        let copy = q.file_path(&id(3), 0);
        fs::remove_file(&copy).unwrap();
        std::os::unix::fs::symlink(&secret, &copy).unwrap();
        assert_eq!(q.chunk("p1", &json!({ "kitId": id(3), "fileIndex": 0, "offset": 0 })).unwrap_err(), "unknown kit");
    }

    #[test]
    fn reads_a_short_length_from_mvhd() {
        let d = temp("mvhd");
        let mut mvhd = vec![0u8; 4];
        mvhd.extend_from_slice(&[0; 8]);
        mvhd.extend_from_slice(&1000u32.to_be_bytes());
        mvhd.extend_from_slice(&15_500u32.to_be_bytes());
        let boxed = |kind: &[u8; 4], body: &[u8]| {
            let mut b = ((body.len() + 8) as u32).to_be_bytes().to_vec();
            b.extend_from_slice(kind);
            b.extend_from_slice(body);
            b
        };
        let mut file = boxed(b"ftyp", b"isom0000");
        file.extend(boxed(b"mdat", &[7u8; 64]));
        file.extend(boxed(b"moov", &boxed(b"mvhd", &mvhd)));
        let p = d.0.join("a.mp4");
        fs::write(&p, &file).unwrap();
        assert_eq!(mp4_duration_ms(&p), Some(15_500));
        fs::write(&p, b"not an mp4 at all").unwrap();
        assert_eq!(mp4_duration_ms(&p), None);
    }
}
