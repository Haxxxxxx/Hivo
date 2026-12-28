use crate::error::app_err;
use crate::daws::{self, Daw};
use crate::models::TemplateInfo;
use std::fs;
use std::path::{Path, PathBuf};

pub(crate) fn validate_name(name: &str) -> Result<&str, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err(app_err("name.empty", "name can't be empty").into());
    }
    if name.chars().any(|c| matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        || name == "."
        || name == ".."
    {
        return Err(app_err("name.badChars", r#"name can't contain / \ : * ? " < > |"#).into());
    }
    // Windows drops a trailing dot or space from a file name (so "Envy."
    // would become another file than the one asked for), and refuses its
    // device names ("CON", "nul.flp") in any folder.
    if name.ends_with('.') || name.chars().any(char::is_control) {
        return Err(app_err("name.badEnd", "name can't end with a dot or contain control characters").into());
    }
    if is_reserved_on_windows(name) {
        return Err(app_err("name.reserved", format!("\"{name}\" is a name Windows reserves; pick another")).with("name", name).into());
    }
    Ok(name)
}

/// CON, PRN, AUX, NUL, COM1-9, LPT1-9, alone or before an extension.
fn is_reserved_on_windows(name: &str) -> bool {
    let head = name.split('.').next().unwrap_or(name).trim_end().to_ascii_uppercase();
    matches!(head.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || ((head.starts_with("COM") || head.starts_with("LPT")) && head.len() == 4 && head.as_bytes()[3].is_ascii_digit() && head.as_bytes()[3] != b'0')
}

/// `<dir>/<base>.<ext>`, or `<base> (2).<ext>`, `(3)`… if taken.
pub(crate) fn free_path(dir: &Path, base: &str, ext: &str) -> PathBuf {
    let first = dir.join(format!("{base}.{ext}"));
    if !first.exists() {
        return first;
    }
    (2..)
        .map(|n| dir.join(format!("{base} ({n}).{ext}")))
        .find(|p| !p.exists())
        .expect("unbounded range always yields a free path")
}

/// Copies `from` to a NEW file `to`: fails if anything (a file, a symlink)
/// is already there, so a copy can never overwrite or write through a link
/// that appeared after a check. A half-written copy is removed.
pub(crate) fn copy_file(from: &Path, to: &Path) -> Result<(), String> {
    copy_new(from, to).map_err(|e| copy_failed(from, to, e))
}

fn copy_new(from: &Path, to: &Path) -> std::io::Result<()> {
    let mut src = fs::File::open(from)?;
    let mut dst = fs::OpenOptions::new().write(true).create_new(true).open(to)?;
    let copied = std::io::copy(&mut src, &mut dst).and_then(|_| dst.sync_all());
    if copied.is_err() {
        drop(dst);
        let _ = fs::remove_file(to);
    }
    copied
}

/// Copies `from` to `<dir>/<base>.<ext>`, or `<base> (2).<ext>`… : the
/// first name that's free at the moment the file is created (create_new),
/// not at the moment it was checked.
fn copy_to_free_path(from: &Path, dir: &Path, base: &str, ext: &str) -> Result<PathBuf, String> {
    let names = std::iter::once(format!("{base}.{ext}")).chain((2..1000).map(|n| format!("{base} ({n}).{ext}")));
    for name in names {
        let to = dir.join(name);
        match copy_new(from, &to) {
            Ok(()) => return Ok(to),
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(copy_failed(from, &to, e)),
        }
    }
    Err(app_err("io.noFreeName", format!("no free name for \"{base}.{ext}\" in {}", dir.display())).with("name", format!("{base}.{ext}")).into())
}

pub(crate) fn copy_failed(from: &Path, to: &Path, e: std::io::Error) -> String {
    app_err("io.copy", format!("could not copy {} → {}: {e}", from.display(), to.display()))
        .with("name", from.file_name().unwrap_or_default().to_string_lossy().to_string())
        .into()
}

/// Where FL keeps its factory templates. Windows: `<install>/Data/Templates`.
/// macOS: somewhere inside the `.app` bundle (the exe is in
/// `Contents/MacOS`), so look for a `Data/Templates` folder in the bundle
/// rather than hardcoding a layout that varies between FL versions.
fn factory_templates_dir(fl_studio_path: &str) -> Option<PathBuf> {
    let exe = Path::new(fl_studio_path);
    let windows_layout = exe.parent()?.join("Data").join("Templates");
    if windows_layout.is_dir() {
        return Some(windows_layout);
    }
    let bundle = exe.ancestors().find(|a| a.extension().is_some_and(|x| x.eq_ignore_ascii_case("app")))?;
    walkdir::WalkDir::new(bundle.join("Contents"))
        .max_depth(5)
        .into_iter()
        .filter_map(|e| e.ok())
        .find(|e| {
            e.file_type().is_dir()
                && e.file_name() == "Templates"
                && e.path().parent().and_then(Path::file_name).is_some_and(|n| n == "Data")
        })
        .map(|e| e.path().to_path_buf())
}

/// FL Studio from Settings, if it's set and is FL Studio.
pub(crate) fn fl_from_settings(app: &tauri::AppHandle) -> Option<String> {
    crate::scope::Scope::load(app).ok()?.fl_studio().ok().map(|p| p.to_string_lossy().to_string())
}

/// FL's factory templates: `<templates>/<category>/<name>/<name>.flp`.
#[tauri::command]
pub fn list_templates(app: tauri::AppHandle) -> Vec<TemplateInfo> {
    templates_for(fl_from_settings(&app))
}

fn templates_for(fl_studio_path: Option<String>) -> Vec<TemplateInfo> {
    let Some(base) = fl_studio_path.as_deref().and_then(factory_templates_dir) else {
        return Vec::new();
    };
    let mut templates: Vec<TemplateInfo> = walkdir::WalkDir::new(&base)
        .max_depth(3)
        .into_iter()
        .filter_map(|e| e.ok())
        .filter(|e| {
            e.file_type().is_file()
                && e.path().extension().is_some_and(|x| x.eq_ignore_ascii_case("flp"))
        })
        .map(|e| {
            let path = e.path();
            let category = path
                .strip_prefix(&base)
                .ok()
                .and_then(|rel| rel.components().next())
                .map(|c| c.as_os_str().to_string_lossy().to_string())
                .unwrap_or_default();
            TemplateInfo {
                name: path.file_stem().unwrap_or_default().to_string_lossy().to_string(),
                category,
                path: path.to_string_lossy().to_string(),
            }
        })
        .collect();
    templates.sort_by(|a, b| (&a.category, &a.name).cmp(&(&b.category, &b.name)));
    templates
}

/// The template FL itself uses for File → New, from its registry settings.
#[tauri::command]
pub fn default_template(app: tauri::AppHandle) -> Option<String> {
    default_template_for(fl_from_settings(&app))
}

fn default_template_for(fl_studio_path: Option<String>) -> Option<String> {
    #[cfg(target_os = "windows")]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        let install_dir = Path::new(fl_studio_path.as_deref()?).parent()?.to_path_buf();
        let image_line = winreg::RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey("SOFTWARE\\Image-Line")
            .ok()?;
        // Newest "FL Studio NN" key first.
        let mut versions: Vec<String> = image_line
            .enum_keys()
            .filter_map(|k| k.ok())
            .filter(|k| k.starts_with("FL Studio "))
            .collect();
        versions.sort_by_key(|k| k[10..].parse::<u32>().unwrap_or(0));
        versions.into_iter().rev().find_map(|v| {
            let raw: String = image_line
                .open_subkey(format!("{v}\\General"))
                .ok()?
                .get_value("Template")
                .ok()?;
            let path = raw.replace("%FLStudioFactoryData%", &install_dir.to_string_lossy());
            Path::new(&path).exists().then_some(path)
        })
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = fl_studio_path;
        None
    }
}

/// New song from a template, laid out the way FL does it:
/// `<parent>/<name>/<name>.flp`. Returns the new .flp path.
#[tauri::command]
pub fn create_project(app: tauri::AppHandle, template_path: String, parent_folder: String, name: String) -> Result<String, String> {
    let scope = crate::scope::Scope::load(&app)?;
    let fl = fl_from_settings(&app);
    let parent = scope.folder_in_roots(&parent_folder)?;
    check_template(&scope, fl, &template_path)?;
    // The song folder may already exist (or be a symlink planted there):
    // what it really points at must still be inside a linked folder.
    create_in(&template_path, &parent, &name, |dir| scope.folder_in_roots(&dir.to_string_lossy()).map(|_| ()))
}

/// A template is an .flp from FL's factory templates, FL's own default
/// template, or a project in a linked folder. Nothing else is copied.
pub(crate) fn check_template(scope: &crate::scope::Scope, fl: Option<String>, template_path: &str) -> Result<(), String> {
    let template = Path::new(template_path);
    let is_flp = template.extension().is_some_and(|e| e.eq_ignore_ascii_case("flp"));
    let real = template.canonicalize().map_err(|_| template_missing(template_path))?;
    let factory = fl.as_deref().and_then(factory_templates_dir).and_then(|d| d.canonicalize().ok());
    let allowed = factory.is_some_and(|d| real.starts_with(d))
        || default_template_for(fl).is_some_and(|d| Path::new(&d).canonicalize().is_ok_and(|d| d == real))
        || scope.fl_project(template_path).is_ok();
    if !is_flp || !allowed {
        return Err(app_err("template.notFl", format!("not an FL Studio template: {template_path}")).with("path", template_path).into());
    }
    Ok(())
}

/// `in_scope` is called on the parent folder and on the song folder once it
/// exists: both resolve (symlinks followed) inside a linked folder, or
/// nothing is created.
fn create_in(template_path: &str, parent_folder: &Path, name: &str, in_scope: impl Fn(&Path) -> Result<(), String>) -> Result<String, String> {
    let name = validate_name(name)?;
    let template = Path::new(template_path);
    if !template.is_file() {
        return Err(template_missing(template_path));
    }
    in_scope(parent_folder)?;
    let dir = parent_folder.join(name);
    let target = dir.join(format!("{name}.flp"));
    if fs::symlink_metadata(&target).is_ok() {
        return Err(project_exists(name));
    }
    match fs::create_dir(&dir) {
        Ok(()) => {}
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {}
        Err(e) => return Err(app_err("project.mkdir", format!("could not create project folder: {e}")).into()),
    }
    in_scope(&dir)?;
    copy_file(template, &target).map_err(|e| {
        if target.exists() {
            project_exists(name)
        } else {
            e
        }
    })?;
    Ok(target.to_string_lossy().to_string())
}

fn template_missing(path: &str) -> String {
    app_err("template.missing", format!("template not found: {path}")).with("path", path).into()
}

fn project_exists(name: &str) -> String {
    app_err("project.exists", format!("a project named \"{name}\" already exists there")).with("name", name).into()
}

/// The project file's own extension, as written (`flp`, `als`, `RPP`…).
fn project_ext(path: &Path) -> Result<String, String> {
    Daw::of_project(path).ok_or_else(|| String::from(app_err("scope.notProject", format!("not a project file: {}", path.display())).with("path", path.display().to_string())))?;
    Ok(path.extension().unwrap_or_default().to_string_lossy().to_string())
}

/// "Save as new version": copy the project next to itself under a new name,
/// sharing the same Audio/ and Samples/ folders.
#[tauri::command]
pub fn duplicate_project(app: tauri::AppHandle, project_path: String, new_name: String) -> Result<String, String> {
    crate::scope::Scope::load(&app)?.project(&project_path)?;
    duplicate(project_path, new_name)
}

fn duplicate(project_path: String, new_name: String) -> Result<String, String> {
    let new_name = validate_name(&new_name)?;
    let src = Path::new(&project_path);
    let dir = src.parent().ok_or_else(|| String::from(app_err("project.badPath", "invalid project path")))?;
    let ext = project_ext(src)?;
    let target = dir.join(format!("{new_name}.{ext}"));
    if target.exists() {
        return Err(app_err("project.nameTaken", format!("\"{new_name}.{ext}\" already exists in that folder")).with("name", format!("{new_name}.{ext}")).into());
    }
    copy_file(src, &target)?;
    Ok(target.to_string_lossy().to_string())
}

/// What the reader can see changing between a backup and the project now.
///
/// Deliberately not a file diff: a `.flp` is a binary chunk stream, and two
/// saves of the same song differ in bytes everywhere. These are the facts the
/// readers already extract, which is also all that can be said honestly.
#[derive(Debug, Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupDiff {
    pub tempo_before: Option<f64>,
    pub tempo_now: Option<f64>,
    pub time_sig_before: Option<String>,
    pub time_sig_now: Option<String>,
    /// In the backup and not in the project now, and the other way round.
    pub plugins_gone: Vec<String>,
    pub plugins_added: Vec<String>,
    pub samples_gone: Vec<String>,
    pub samples_added: Vec<String>,
    pub tracks_gone: Vec<String>,
    pub tracks_added: Vec<String>,
    /// Nothing above differs. NOT "the files are identical": automation,
    /// mixer settings and note data are invisible to the reader, so this
    /// says only that nothing it can see moved.
    pub same: bool,
    /// Whether anything is read from inside this DAW's projects at all.
    ///
    /// False for Pro Tools, Cubase, Bitwig and BandLab, whose formats are
    /// closed. `read_project` answers for them with EMPTY metadata rather
    /// than an error, so without this flag two versions of a Cubase song
    /// would compare equal and the screen would report "nothing changed" —
    /// a confident answer to a question that was never asked.
    pub readable: bool,
}

/// Names in `before` that are not in `after`, and the reverse, compared
/// case- and space-insensitively but reported as they were written.
fn moved(before: &[String], after: &[String]) -> (Vec<String>, Vec<String>) {
    let fold = |v: &str| v.trim().to_lowercase();
    let b: std::collections::HashSet<String> = before.iter().map(|v| fold(v)).collect();
    let a: std::collections::HashSet<String> = after.iter().map(|v| fold(v)).collect();
    (
        before.iter().filter(|v| !a.contains(&fold(v))).cloned().collect(),
        after.iter().filter(|v| !b.contains(&fold(v))).cloned().collect(),
    )
}

/// A sample is shown by its file name: the stored path is often a long
/// `%FLStudioFactoryData%` or drive-letter string, and a sample that merely
/// moved on disk is not a change to the song.
fn sample_names(paths: &[String]) -> Vec<String> {
    paths
        .iter()
        .map(|p| p.rsplit(['/', '\\']).next().unwrap_or(p).to_string())
        .filter(|n| !n.is_empty())
        .collect()
}

fn read_meta(path: &str) -> Result<crate::flp_metadata::FlpMetadata, String> {
    let file = Path::new(path);
    let daw = Daw::of_backup_file(file)
        .or_else(|| Daw::of_project(file))
        .ok_or_else(|| String::from(app_err("backup.notBackup", format!("not a project file: {path}")).with("path", path)))?;
    // The readers run on whatever is on disk; the scanner wraps them the same
    // way, because a damaged project must not take the window with it.
    match std::panic::catch_unwind(|| daws::read_project(daw, file)) {
        Ok(Ok(meta)) => Ok(meta),
        Ok(Err(e)) => Err(app_err("backup.compare", format!("could not read {path}: {e}")).with("path", path).into()),
        Err(_) => Err(app_err("backup.compare", format!("the reader crashed on {path}")).with("path", path).into()),
    }
}

/// What changed between a backup and the project as it stands now.
///
/// Restoring was a leap: the backups list shows a date and a size, so the
/// only way to find the version you wanted was to restore one and open it.
/// This reads both and says what moved, without touching either file.
#[tauri::command]
pub async fn compare_backup(app: tauri::AppHandle, backup_path: String, project_path: String) -> Result<BackupDiff, String> {
    let scope = crate::scope::Scope::load(&app)?;
    scope.project(&project_path)?;
    // Exactly the gate `restore_backup` uses: listed by the last scan, and
    // still inside a linked folder.
    if !crate::scanner::is_listed_backup(Path::new(&backup_path)) || scope.known_file(&backup_path).is_err() {
        return Err(app_err("backup.notListed", format!("not a backup of a linked project: {backup_path}"))
            .with("path", backup_path.as_str())
            .into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let readable = Daw::of_project(Path::new(&project_path)).is_some_and(daws::readable);
        let before = read_meta(&backup_path)?;
        let now = read_meta(&project_path)?;
        let sig = |m: &crate::flp_metadata::FlpMetadata| match (m.time_sig_num, m.time_sig_denom) {
            (Some(n), Some(d)) => Some(format!("{n}/{d}")),
            _ => None,
        };
        let (plugins_gone, plugins_added) = moved(
            &before.plugins.iter().map(|p| p.name.clone()).collect::<Vec<_>>(),
            &now.plugins.iter().map(|p| p.name.clone()).collect::<Vec<_>>(),
        );
        let (samples_gone, samples_added) = moved(&sample_names(&before.samples), &sample_names(&now.samples));
        let (tracks_gone, tracks_added) = moved(&before.mixer_names, &now.mixer_names);
        let mut diff = BackupDiff {
            tempo_before: before.tempo_bpm,
            tempo_now: now.tempo_bpm,
            time_sig_before: sig(&before),
            time_sig_now: sig(&now),
            plugins_gone,
            plugins_added,
            samples_gone,
            samples_added,
            tracks_gone,
            tracks_added,
            same: false,
            readable,
        };
        diff.same = diff.tempo_before == diff.tempo_now
            && diff.time_sig_before == diff.time_sig_now
            && diff.plugins_gone.is_empty()
            && diff.plugins_added.is_empty()
            && diff.samples_gone.is_empty()
            && diff.samples_added.is_empty()
            && diff.tracks_gone.is_empty()
            && diff.tracks_added.is_empty();
        Ok(diff)
    })
    .await
    .map_err(|e| String::from(app_err("backup.compare", format!("compare failed: {e}"))))?
}

/// Bring a backup back as a *new* project file next to the project, never
/// overwriting the current version. It gets the project's extension, so a
/// REAPER `.rpp-bak` comes back as `.rpp` and a Cubase `.bak` as `.cpr`.
/// FL's `Envy (overwritten at 16h12).flp` becomes `Envy - restored 16h12.flp`;
/// other DAWs' timestamps are dropped (`Envy - restored.als`).
#[tauri::command]
pub fn restore_backup(app: tauri::AppHandle, backup_path: String, project_path: String) -> Result<String, String> {
    let scope = crate::scope::Scope::load(&app)?;
    scope.project(&project_path)?;
    // Only a backup the last scan listed (the scan only walks linked folders).
    if !crate::scanner::is_listed_backup(Path::new(&backup_path)) || scope.known_file(&backup_path).is_err() {
        return Err(app_err("backup.notListed", format!("not a backup of a linked project: {backup_path}")).with("path", backup_path.as_str()).into());
    }
    restore(backup_path, project_path)
}

fn restore(backup_path: String, project_path: String) -> Result<String, String> {
    let backup = Path::new(&backup_path);
    let project = Path::new(&project_path);
    let dir = project.parent().ok_or_else(|| String::from(app_err("project.badPath", "invalid project path")))?;
    let project_name = project.file_stem().unwrap_or_default().to_string_lossy();
    let ext = project_ext(project)?;
    let daw = Daw::of_backup_file(backup)
        .or_else(|| Daw::of_project(backup))
        .ok_or_else(|| String::from(app_err("backup.notBackup", format!("not a backup file: {backup_path}")).with("path", backup_path.as_str())))?;

    let when = if daw == Daw::FlStudio {
        let stem = backup.file_stem().unwrap_or_default().to_string_lossy().to_string();
        let base_len = daws::backup_base_name(daw, &stem).len();
        stem.get(base_len..)
            .unwrap_or_default()
            .trim()
            .trim_start_matches('(')
            .replace(')', "")
            .replace("overwritten at ", "")
            .replace("autosaved at ", "")
    } else {
        String::new()
    };
    let base = if when.is_empty() {
        format!("{project_name} - restored")
    } else {
        format!("{project_name} - restored {when}")
    };
    let target = copy_to_free_path(backup, dir, &base, &ext)?;
    Ok(target.to_string_lossy().to_string())
}

/// Whether cleanup may delete `path`: a plain file (no `..` tricks) that
/// looks like a backup and that the last scan actually listed as one. Names
/// with quotes, backslashes or control characters are refused outright:
/// nothing legitimate needs them, and they're what breaks out of a quoted
/// string in a script.
fn may_trash(path: &Path, listed: impl Fn(&Path) -> bool) -> bool {
    let name_ok = path
        .file_name()
        .map(|n| n.to_string_lossy())
        .is_some_and(|n| !n.chars().any(|c| c == '"' || c == '\\' || c.is_control()));
    name_ok
        && !path.components().any(|c| matches!(c, std::path::Component::ParentDir))
        && daws::is_backup_file(path)
        && listed(path)
        && fs::symlink_metadata(path).is_ok_and(|m| m.is_file())
}

/// Whether deleting on this path's drive may skip the Recycle Bin / Trash:
/// Windows deletes permanently on removable and network drives, macOS has
/// no Trash on network volumes. Unknown counts as risky.
#[cfg(windows)]
pub fn may_delete_permanently(path: &Path) -> bool {
    use std::os::windows::ffi::OsStrExt;
    use std::path::{Component, Prefix};
    // GetDriveTypeW results (WindowsProgramming): fixed disks are the safe ones.
    const DRIVE_FIXED: u32 = 3;
    let root = match path.components().next() {
        Some(Component::Prefix(p)) => match p.kind() {
            Prefix::Disk(d) | Prefix::VerbatimDisk(d) => format!("{}:\\", d as char),
            _ => return true, // UNC and device paths: network or unknown
        },
        _ => return true,
    };
    let wide: Vec<u16> = std::ffi::OsStr::new(&root).encode_wide().chain(Some(0)).collect();
    unsafe { windows_sys::Win32::Storage::FileSystem::GetDriveTypeW(wide.as_ptr()) != DRIVE_FIXED }
}

#[cfg(target_os = "macos")]
pub fn may_delete_permanently(path: &Path) -> bool {
    use std::os::unix::ffi::OsStrExt;
    let Ok(c) = std::ffi::CString::new(path.as_os_str().as_bytes()) else { return true };
    let mut st: libc::statfs = unsafe { std::mem::zeroed() };
    if unsafe { libc::statfs(c.as_ptr(), &mut st) } != 0 {
        return true;
    }
    // External drives keep their own .Trashes; network volumes have none.
    (st.f_flags & libc::MNT_LOCAL as u32) == 0
}

#[cfg(not(any(windows, target_os = "macos")))]
pub fn may_delete_permanently(_path: &Path) -> bool {
    false
}

/// The paths whose deletion may be permanent (removable or network drive),
/// so the UI can say so before anything is deleted.
#[tauri::command]
pub fn paths_on_risky_volumes(paths: Vec<String>) -> Vec<String> {
    paths.into_iter().filter(|p| may_delete_permanently(Path::new(p))).collect()
}

/// Kept for the backup cleanup's own call site; the rule is the volume's,
/// not the file's, so there is one implementation.
#[tauri::command]
pub fn backups_on_risky_volumes(paths: Vec<String>) -> Vec<String> {
    paths_on_risky_volumes(paths)
}

/// Every path must be a listed backup; ones on a drive without a Recycle Bin
/// only with the user's explicit OK.
fn check_cleanup(paths: &[String], allow_permanent: bool, listed: impl Fn(&Path) -> bool, risky: impl Fn(&Path) -> bool) -> Result<(), String> {
    if let Some(p) = paths.iter().find(|p| !may_trash(Path::new(p), &listed)) {
        return Err(app_err("backup.notListed", format!("refusing to delete non-backup file: {p}")).with("path", p.as_str()).into());
    }
    if !allow_permanent {
        if let Some(p) = paths.iter().find(|p| risky(Path::new(p))) {
            return Err(app_err("backup.permanent", format!("{p} is on a removable or network drive, where it would be deleted permanently")).with("path", p.as_str()).into());
        }
    }
    Ok(())
}

/// Whether deleting a song may touch `path`: the same name and symlink
/// rules the backup cleanup uses, against the set of projects the last
/// scan listed instead of the set of backups.
fn may_trash_project(path: &Path, listed: impl Fn(&Path) -> bool) -> bool {
    let name_ok = path
        .file_name()
        .map(|n| n.to_string_lossy())
        .is_some_and(|n| !n.chars().any(|c| c == '"' || c == '\\' || c.is_control()));
    name_ok
        && !path.components().any(|c| matches!(c, std::path::Component::ParentDir))
        && listed(path)
        && fs::symlink_metadata(path).is_ok_and(|m| m.is_file())
}

/// A song folder left standing after its song was deleted, and what is
/// still in it, so the user can decide about it instead of finding it
/// later in FL's project list.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KeptFolder {
    pub path: String,
    pub files: u32,
    /// A few names, to say what KIND of thing is still there.
    pub examples: Vec<String>,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteOutcome {
    pub deleted: u32,
    pub kept: Vec<KeptFolder>,
}

/// What is still in `dir`, ignoring the operating system's own litter.
fn real_files(dir: &Path, out: &mut Vec<String>, count: &mut u32) {
    let Ok(entries) = fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let Ok(kind) = entry.file_type() else { continue };
        if kind.is_dir() {
            real_files(&entry.path(), out, count);
        } else if !is_litter(&entry.file_name().to_string_lossy()) {
            *count += 1;
            if out.len() < 4 {
                out.push(entry.file_name().to_string_lossy().to_string());
            }
        }
    }
}

/// Files that are not worth keeping a folder alive for.
fn is_litter(name: &str) -> bool {
    matches!(name.to_ascii_lowercase().as_str(), ".ds_store" | "thumbs.db" | "desktop.ini")
}

/// Whether `dir` holds nothing worth keeping: no files except the operating
/// system's own litter, and no subfolder that holds anything either.
///
/// Used to decide whether a song's folder follows the song into the Trash.
/// A folder with ANYTHING real left in it stays — another project, a stem,
/// an exported mixdown, a note. Unreadable means "not empty": the one
/// mistake that cannot be undone is deleting a folder whose contents could
/// not be listed.
fn folder_holds_nothing(dir: &Path) -> bool {
    let Ok(entries) = fs::read_dir(dir) else { return false };
    for entry in entries {
        let Ok(entry) = entry else { return false };
        let Ok(kind) = entry.file_type() else { return false };
        // A symlink is never followed and never counts as empty.
        if kind.is_symlink() {
            return false;
        }
        if kind.is_dir() {
            if !folder_holds_nothing(&entry.path()) {
                return false;
            }
        } else if !is_litter(&entry.file_name().to_string_lossy()) {
            return false;
        }
    }
    true
}

/// Send songs to the Recycle Bin / Trash (recoverable), with the backups
/// that belong to them — a backup outlives nothing once its project is
/// gone. Renders are left alone on purpose: an exported mixdown is a
/// finished thing that stands on its own, and deleting one is not what
/// "delete the project" means to anybody.
///
/// Every path must be a project the last scan listed, inside a folder
/// still linked now, with the same name and symlink rules the backup
/// cleanup applies. Deleting on a drive with no Recycle Bin needs
/// `allow_permanent`, which the UI only sends once the user has been told.
#[tauri::command]
pub async fn trash_projects(app: tauri::AppHandle, paths: Vec<String>, allow_permanent: Option<bool>) -> Result<DeleteOutcome, String> {
    let scope = crate::scope::Scope::load(&app)?;
    let linked = |p: &Path| scope.known_file(&p.to_string_lossy()).is_ok();
    if let Some(p) = paths.iter().find(|p| !may_trash_project(Path::new(p), |x| crate::scanner::is_listed_project(x) && linked(x))) {
        return Err(app_err("project.notListed", format!("refusing to delete a file that is not a listed project: {p}"))
            .with("path", p.as_str())
            .into());
    }
    // Its backups go too, but only ones the scan tied to a project being
    // deleted — never a path the caller supplied.
    let mut all: Vec<String> = paths.clone();
    for p in &paths {
        for b in crate::scanner::backups_of(Path::new(p)) {
            let b = b.to_string_lossy().to_string();
            if may_trash(Path::new(&b), |x| crate::scanner::is_listed_backup(x) && linked(x)) {
                all.push(b);
            }
        }
    }
    if !allow_permanent.unwrap_or(false) {
        if let Some(p) = all.iter().find(|p| may_delete_permanently(Path::new(p))) {
            return Err(app_err("project.permanent", format!("{p} is on a removable or network drive, where it would be deleted permanently"))
                .with("path", p.as_str())
                .into());
        }
    }
    // A song lives in a folder of its own, so deleting only the .flp left
    // "Ocean copy 2" sitting in FL's Projects list with nothing in it. The
    // folder follows ONLY when removing the song would leave it holding
    // nothing real — never a linked root itself, which is the user's own
    // Projects folder and not a song.
    let roots: Vec<PathBuf> = scope.folders().to_vec();
    let mut folders: Vec<PathBuf> = Vec::new();
    for p in &paths {
        let Some(dir) = Path::new(p).parent() else { continue };
        if roots.iter().any(|r| r == dir) || folders.iter().any(|f| f == dir) {
            continue;
        }
        folders.push(dir.to_path_buf());
    }

    let count = paths.len() as u32;
    let kept = tauri::async_runtime::spawn_blocking(move || {
        #[allow(unused_mut)]
        let mut ctx = trash::TrashContext::default();
        #[cfg(target_os = "macos")]
        {
            use trash::macos::{DeleteMethod, TrashContextExtMacos};
            ctx.set_delete_method(DeleteMethod::NsFileManager);
        }
        ctx.delete_all(&all)?;
        // Checked AFTER the files are gone, so the question is what the
        // folder holds now and not what it held a moment ago.
        let (empty, busy): (Vec<&PathBuf>, Vec<&PathBuf>) =
            folders.iter().partition(|d| folder_holds_nothing(d) && !holds_a_song(d));
        if !empty.is_empty() {
            ctx.delete_all(&empty)?;
        }
        // The rest are REPORTED, never quietly taken. A song folder often
        // still holds the takes recorded into it and the mixdown bounced
        // out of it; deleting someone's vocal takes as a side effect of
        // deleting a project file is not a thing to do without asking.
        let kept = busy
            .into_iter()
            .map(|d| {
                let (mut examples, mut files) = (Vec::new(), 0);
                real_files(d, &mut examples, &mut files);
                KeptFolder { path: d.to_string_lossy().to_string(), files, examples }
            })
            .collect::<Vec<_>>();
        Ok::<Vec<KeptFolder>, trash::Error>(kept)
    })
    .await
    .map_err(|e| app_err("project.trash", format!("delete failed: {e}")))?
    .map_err(|e| app_err("project.trash", format!("could not move the song to the Recycle Bin: {e}")))?;
    Ok(DeleteOutcome { deleted: count, kept })
}

/// FL's own folders inside a Projects root. They are not songs and are
/// never leftovers, whatever they happen to contain.
const FL_OWN_FOLDERS: &[&str] = &["backup", "templates", "presets", "rendered", "audio", "samples"];

/// Whether `dir` is a folder a deleted song left behind, and so may be
/// offered and deleted. ONE rule, so the screen that lists them and the
/// command that deletes them cannot disagree — they did, and the delete
/// was the lenient one.
///
/// A leftover is a DIRECT child of a linked root (resolved, not compared
/// as text), never a root itself, never one of FL's own folders, and
/// holds no song anywhere beneath it.
fn is_leftover_folder(scope: &crate::scope::Scope, dir: &Path) -> bool {
    // Resolved, so a symlink or junction inside a root cannot point the
    // delete at `~/Documents`. `folder_in_roots` canonicalises; comparing
    // the path as text does not.
    let Some(real) = crate::scope::resolve(dir) else { return false };
    let roots: Vec<PathBuf> = scope.folders().iter().filter_map(|r| crate::scope::resolve(r)).collect();
    // A root nested inside another root is still a root, not a leftover.
    if roots.iter().any(|r| *r == real) {
        return false;
    }
    // The OUTERMOST linked folder it sits in. `starts_with` compares whole
    // components, so `/Music/Beats2` is not inside `/Music/Beats`.
    //
    // Outermost, not nearest: the walk up stops at the root, so the nearest
    // one checks the fewest ancestors. With nested linked folders — someone
    // links a song's folder as well as the library around it — the nearest
    // root can BE the song's folder, and then its `Vocals/` is a direct
    // child of a root with nothing between them to check. Starting from the
    // outermost means every folder in between is looked at.
    let Some(root) = roots.iter().filter(|r| real.starts_with(r)).min_by_key(|r| r.components().count()) else {
        return false;
    };
    // A linked folder is exempt from the song-folder check above, since a
    // project sitting loose in it doesn't make a junk folder beside that
    // project part of the song. But if the root IS a song's own folder —
    // someone linked one song rather than their library — then everything
    // inside it belongs to that song.
    if is_a_song_folder(root) {
        return false;
    }
    let name = real.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
    !FL_OWN_FOLDERS.contains(&name.as_str())
        && !name.is_empty()
        && fs::symlink_metadata(&real).is_ok_and(|m| m.is_dir())
        && !under_a_song_folder(&real, root)
        && !holds_a_song(&real)
}

/// Whether a folder this one sits inside is a song's OWN folder.
///
/// This is the thing that keeps a live song's `Audio/` and `Samples/` out
/// of the leftovers list. It used to be done by demanding that a leftover's
/// parent BE a linked folder, which was safe but blind: in a tree like
/// `Beats/2026/Trap/Envy/` nothing below the first level could ever be
/// reached, so the screen found nothing for anyone whose folders are not
/// flat — the case it was built for.
///
/// Walked here rather than left to `orphan_folders`, because the delete
/// command re-derives this rule for itself and must never trust the path
/// it was handed to have been reached by a safe route. The linked folder
/// itself is not a song folder even when a project sits loose in it: a
/// junk folder beside that project is still a leftover, and FL's own
/// folder names are refused separately.
fn under_a_song_folder(real: &Path, root: &Path) -> bool {
    let mut cur = real.parent();
    while let Some(d) = cur {
        if d == root {
            return false;
        }
        if is_a_songs_own_folder(d) {
            return true;
        }
        cur = d.parent();
    }
    // Walked out of the tree without meeting the root: refuse.
    true
}

/// Whether `dir` is the folder a song itself lives in: it directly holds a
/// project file, or a `BandLab/` folder, which is how a sketch song looks.
///
/// FAILS CLOSED. Unreadable, or one unreadable entry, and the answer is
/// "yes, a song lives here", because the only thing this gates is whether
/// something may be offered for deletion.
fn is_a_song_folder(dir: &Path) -> bool {
    let Ok(entries) = fs::read_dir(dir) else { return true };
    for e in entries {
        let Ok(e) = e else { return true };
        let Ok(k) = e.file_type() else { return true };
        // A symlink is NOT skipped here, unlike the walk: a project file or
        // a `BandLab` folder reached through one is still a song living in
        // this folder, and skipping it made the folder look songless.
        if e.file_name().eq_ignore_ascii_case(crate::sketch::SKETCH_DIR) {
            return true;
        }
        if !k.is_dir() && Daw::of_project(&e.path()).is_some() {
            return true;
        }
        if k.is_symlink() && Daw::of_project(&e.path()).is_some() {
            return true;
        }
    }
    false
}

/// Whether a folder BETWEEN a candidate and its linked folder is a song's
/// own, counting a song whose project sits in a subfolder.
///
/// `Envy/Project/Envy.flp` with the takes in `Envy/Vocals/` is how Reaper,
/// Studio One and plenty of FL users file a song. Reading only the direct
/// children of `Envy` found no project, so `Envy/Vocals` came through as an
/// orphan: a live song's vocal takes offered for deletion.
///
/// Structurally that layout is IDENTICAL to a category folder holding
/// songs — `Trap/Envy(live)` beside `Trap/OldJunk` has the same shape — so
/// nothing about the shape can separate them. The count can: one song below
/// means this folder IS that song, several means it holds songs.
///
/// The cost of being wrong is not symmetrical, so this errs towards "it's a
/// song". Counting stops at two, so a large tree is cheap, and the price of
/// the careful answer is only that an orphan sitting beside the LAST
/// remaining song in a folder is not offered for deletion.
fn is_a_songs_own_folder(dir: &Path) -> bool {
    is_a_song_folder(dir) || songs_below(dir, 2) == 1
}

/// Songs anywhere below `dir`, counted no further than `cap`.
///
/// FAILS CLOSED: any unreadable folder or entry answers 1, which makes the
/// caller treat `dir` as a song's own folder and refuse everything inside.
fn songs_below(dir: &Path, cap: usize) -> usize {
    let mut found = 0;
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        let Ok(entries) = fs::read_dir(&d) else { return 1 };
        let is_bandlab = d.file_name().is_some_and(|n| n.eq_ignore_ascii_case(crate::sketch::SKETCH_DIR));
        for e in entries {
            let Ok(e) = e else { return 1 };
            let Ok(k) = e.file_type() else { return 1 };
            if k.is_symlink() {
                // Can't be followed safely, and can't be dismissed either.
                if Daw::of_project(&e.path()).is_some() {
                    found += 1;
                }
                continue;
            }
            if k.is_dir() {
                stack.push(e.path());
            } else if Daw::of_project(&e.path()).is_some() || (is_bandlab && crate::sketch::is_sketch_audio(&e.path())) {
                found += 1;
            }
            if found >= cap {
                return found;
            }
        }
    }
    found
}

/// Folders left behind by a song that is gone.
///
/// The prompt after a delete only speaks once, and only to whoever is
/// looking. A folder orphaned before that existed — or by a delete where
/// the prompt was dismissed — had no way back: Hivo stopped seeing it as
/// a song the moment its project file went, so nothing in the app could
/// offer to clean it up. This finds them again.
///
/// A leftover is a folder directly inside a linked root that holds no
/// project file anywhere beneath it, holds at least one real file, and is
/// not one of FL's own folders.
/// Off the main thread: this reads every folder in the library, and now
/// walks down instead of listing one level, so on a big library or a
/// mapped network drive it would otherwise freeze the window.
#[tauri::command]
pub async fn orphan_folders(app: tauri::AppHandle) -> Result<Vec<KeptFolder>, String> {
    let scope = crate::scope::Scope::load(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut out = Vec::new();
        for root in scope.folders() {
            collect_leftovers(&scope, Path::new(root), 0, &mut out);
        }
        out.sort_by(|a, b| a.path.cmp(&b.path));
        out
    })
    .await
    .map_err(|e| app_err("project.leftovers", format!("could not look for leftover folders: {e}")).into())
}

/// How far down a linked folder leftovers are looked for. A tree like
/// `Beats/2026/Trap/Envy/` is four, and people nest by artist and album
/// too; past this it stops rather than walk a whole drive.
const LEFTOVER_DEPTH: usize = 8;

/// Walks down from a linked folder collecting leftovers.
///
/// It descends only through folders that still hold a song somewhere below
/// and are not a song's own folder, and it never looks inside a leftover it
/// has already found: the folder is offered whole, not piece by piece.
fn collect_leftovers(scope: &crate::scope::Scope, dir: &Path, depth: usize, out: &mut Vec<KeptFolder>) {
    if depth >= LEFTOVER_DEPTH {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let Ok(kind) = entry.file_type() else { continue };
        if !kind.is_dir() || kind.is_symlink() {
            continue;
        }
        let sub = entry.path();
        if is_leftover_folder(scope, &sub) {
            let (mut examples, mut files) = (Vec::new(), 0);
            real_files(&sub, &mut examples, &mut files);
            if files > 0 {
                out.push(KeptFolder { path: sub.to_string_lossy().to_string(), files, examples });
            }
            // Offered whole: its own subfolders are part of it.
            continue;
        }
        // Not a leftover because a song still lives below it (or it is a
        // song's own folder, which `is_leftover_folder` refuses): the
        // orphan we are looking for may be deeper in.
        if !is_a_song_folder(&sub) {
            collect_leftovers(scope, &sub, depth + 1, out);
        }
    }
}

/// Whether a song lives anywhere beneath `dir`.
///
/// Two things this has to get right, because saying "no" deletes a folder:
///
/// A project file is not the only kind of song. A BandLab sketch is a
/// folder holding `BandLab/` with audio in it and NO project file, and the
/// scanner lists it as a song of its own (`sketch_of`). Judging by
/// extension alone called those folders empty and offered a real song for
/// deletion — the one route that could destroy a sketch, since the delete
/// path itself cannot touch one.
///
/// And it FAILS CLOSED. A directory that cannot be listed — permissions,
/// macOS TCC, an offline cloud placeholder — counts as holding a song.
/// `folder_holds_nothing` already works that way; this did the opposite,
/// so a song in an unreadable subfolder made its own folder disposable.
fn holds_a_song(dir: &Path) -> bool {
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        let Ok(entries) = fs::read_dir(&d) else { return true };
        let is_bandlab = d.file_name().is_some_and(|n| n.eq_ignore_ascii_case("BandLab"));
        for e in entries {
            let Ok(e) = e else { return true };
            let Ok(k) = e.file_type() else { return true };
            if k.is_symlink() {
                continue;
            }
            if k.is_dir() {
                stack.push(e.path());
            } else if Daw::of_project(&e.path()).is_some() {
                return true;
            } else if is_bandlab && crate::sketch::is_sketch_audio(&e.path()) {
                return true;
            }
        }
    }
    false
}

/// Send a song folder left behind by a delete to the Recycle Bin, with
/// whatever is still in it.
///
/// Only a folder that no longer holds a project file: the song must
/// already be gone, so this can clean up after a delete and can never be
/// pointed at a folder whose project is still there. It must sit inside a
/// linked root and not BE one — a linked root is the user's Projects
/// folder, not a song. Recoverable, like everything else here.
#[tauri::command]
pub async fn trash_song_folders(app: tauri::AppHandle, folders: Vec<String>) -> Result<u32, String> {
    let scope = crate::scope::Scope::load(&app)?;
    for f in &folders {
        let dir = Path::new(f);
        let name_ok = dir
            .file_name()
            .map(|n| n.to_string_lossy())
            .is_some_and(|n| !n.chars().any(|c| c == '"' || c == '\\' || c.is_control()));
        if !name_ok || !is_leftover_folder(&scope, dir) {
            return Err(app_err("project.folderNotEmpty", format!("refusing to delete {f}"))
                .with("path", f.as_str())
                .into());
        }
    }
    // Same rule as every other delete here: a drive with no Recycle Bin
    // would destroy the folder outright, and a song folder holds takes.
    if let Some(f) = folders.iter().find(|f| may_delete_permanently(Path::new(f))) {
        return Err(app_err("project.permanent", format!("{f} is on a removable or network drive, where it would be deleted permanently"))
            .with("path", f.as_str())
            .into());
    }
    let count = folders.len() as u32;
    tauri::async_runtime::spawn_blocking(move || {
        #[allow(unused_mut)]
        let mut ctx = trash::TrashContext::default();
        #[cfg(target_os = "macos")]
        {
            use trash::macos::{DeleteMethod, TrashContextExtMacos};
            ctx.set_delete_method(DeleteMethod::NsFileManager);
        }
        // Checked again here, immediately before each delete: validating
        // the whole batch up front leaves a window in which FL or a sync
        // client writes a project into one of them.
        //
        // The WHOLE rule is re-derived, not just `holds_a_song`. A project
        // saved into a parent between the listing and the click makes the
        // folder part of a live song without putting anything inside it,
        // which `holds_a_song` alone cannot see.
        //
        // What gets deleted is the resolved path the rule was checked
        // against, never the caller's string: if a parent component is
        // swapped for a symlink in that window, the delete would follow it.
        for f in &folders {
            let dir = Path::new(f);
            if !is_leftover_folder(&scope, dir) {
                continue;
            }
            let Some(real) = crate::scope::resolve(dir) else { continue };
            ctx.delete(&real)?;
        }
        Ok::<(), trash::Error>(())
    })
    .await
    .map_err(|e| app_err("project.trash", format!("delete failed: {e}")))?
    .map_err(|e| app_err("project.trash", format!("could not move the folder to the Recycle Bin: {e}")))?;
    Ok(count)
}

/// Send backups to the Recycle Bin / Trash (recoverable). Refuses anything
/// the last scan didn't list as a backup, so a bad call can't touch real
/// projects; refuses backups on drives without a Recycle Bin unless
/// `allow_permanent` (the user confirmed a permanent delete).
#[tauri::command]
pub async fn trash_backups(app: tauri::AppHandle, paths: Vec<String>, allow_permanent: Option<bool>) -> Result<u32, String> {
    // Listed by the last scan AND inside a folder that's still linked now
    // (a folder unlinked since that scan is off limits).
    let scope = crate::scope::Scope::load(&app)?;
    trash_listed(paths, allow_permanent, |p| scope.known_file(&p.to_string_lossy()).is_ok()).await
}

async fn trash_listed(paths: Vec<String>, allow_permanent: Option<bool>, linked: impl Fn(&Path) -> bool) -> Result<u32, String> {
    let listed = |p: &Path| crate::scanner::is_listed_backup(p) && linked(p);
    check_cleanup(&paths, allow_permanent.unwrap_or(false), listed, may_delete_permanently)?;
    let count = paths.len() as u32;
    tauri::async_runtime::spawn_blocking(move || {
        #[allow(unused_mut)]
        let mut ctx = trash::TrashContext::default();
        // NSFileManager, not Finder via AppleScript: no script built from
        // file names, and no Finder automation permission prompt.
        #[cfg(target_os = "macos")]
        {
            use trash::macos::{DeleteMethod, TrashContextExtMacos};
            ctx.set_delete_method(DeleteMethod::NsFileManager);
        }
        ctx.delete_all(&paths)
    })
    .await
    .map_err(|e| app_err("backup.trash", format!("cleanup failed: {e}")))?
    .map_err(|e| app_err("backup.trash", format!("could not move backups to the Recycle Bin: {e}")))?;
    Ok(count)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_bad_names() {
        assert!(validate_name("").is_err());
        assert!(validate_name("a/b").is_err());
        assert!(validate_name("..").is_err());
        assert_eq!(validate_name("  Envy v2 ").unwrap(), "Envy v2");
        for bad in ["Envy.", "Envy. ", "CON", "con", "nul.flp", "Com1", "LPT9", "AUX .x", "Tab\there"] {
            assert!(validate_name(bad).is_err(), "{bad}");
        }
        for ok in ["Console", "COM0", "COM10", "Envy v2.1", "Lpt", "Nulle part"] {
            assert!(validate_name(ok).is_ok(), "{ok}");
        }
    }

    #[test]
    fn restore_never_overwrites() {
        let dir = std::env::temp_dir().join(format!("flsm-restore-{}", std::process::id()));
        fs::create_dir_all(dir.join("Backup")).unwrap();
        let project = dir.join("Envy.flp");
        let backup = dir.join("Backup").join("Envy (overwritten at 16h12).flp");
        fs::write(&project, b"current").unwrap();
        fs::write(&backup, b"old").unwrap();

        let p = project.to_string_lossy().to_string();
        let b = backup.to_string_lossy().to_string();
        let first = restore(b.clone(), p.clone()).unwrap();
        let second = restore(b, p).unwrap();

        assert!(first.ends_with("Envy - restored 16h12.flp"), "{first}");
        assert!(second.ends_with("Envy - restored 16h12 (2).flp"), "{second}");
        assert_eq!(fs::read(&project).unwrap(), b"current");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn copies_never_overwrite() {
        let dir = std::env::temp_dir().join(format!("flsm-copynew-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let from = dir.join("a.flp");
        let to = dir.join("b.flp");
        fs::write(&from, b"new").unwrap();
        fs::write(&to, b"mine").unwrap();
        assert!(copy_file(&from, &to).is_err());
        assert_eq!(fs::read(&to).unwrap(), b"mine");
        let free = copy_to_free_path(&from, &dir, "b", "flp").unwrap();
        assert!(free.ends_with("b (2).flp"), "{}", free.display());
        assert_eq!(fs::read(&free).unwrap(), b"new");
        let _ = fs::remove_dir_all(&dir);
    }

    #[cfg(unix)]
    #[test]
    fn create_refuses_a_song_folder_linked_out_of_scope() {
        let dir = std::env::temp_dir().join(format!("flsm-create-link-{}", std::process::id()));
        let linked = dir.join("linked");
        let outside = dir.join("outside");
        fs::create_dir_all(&linked).unwrap();
        fs::create_dir_all(&outside).unwrap();
        let template = dir.join("template.flp");
        fs::write(&template, b"template bytes").unwrap();
        std::os::unix::fs::symlink(&outside, linked.join("Envy")).unwrap();
        let root = linked.canonicalize().unwrap();
        let in_scope = |p: &Path| {
            if p.canonicalize().is_ok_and(|r| r.starts_with(&root)) { Ok(()) } else { Err("out of scope".to_string()) }
        };
        assert!(create_in(&template.to_string_lossy(), &linked, "Envy", in_scope).is_err());
        assert!(!outside.join("Envy.flp").exists());
        assert!(create_in(&template.to_string_lossy(), &linked, "Other", in_scope).is_ok());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn creates_and_versions_projects_without_clobbering() {
        let dir = std::env::temp_dir().join(format!("flsm-create-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let template = dir.join("template.flp");
        fs::write(&template, b"template bytes").unwrap();
        let t = template.to_string_lossy().to_string();
        let parent = dir.to_string_lossy().to_string();

        let created = create_in(&t, Path::new(&parent), "Envy", |_| Ok(())).unwrap();
        assert!(created.ends_with(&format!("Envy{}Envy.flp", std::path::MAIN_SEPARATOR)), "{created}");
        assert_eq!(fs::read(&created).unwrap(), b"template bytes");
        // Same name again must fail, not overwrite.
        fs::write(&created, b"my work").unwrap();
        assert!(create_in(&t, Path::new(&parent), "Envy", |_| Ok(())).is_err());
        assert_eq!(fs::read(&created).unwrap(), b"my work");

        let v2 = duplicate(created.clone(), "Envy v2".into()).unwrap();
        assert_eq!(fs::read(&v2).unwrap(), b"my work");
        assert!(duplicate(created, "Envy v2".into()).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    /// Proves a delete is RECOVERABLE: the file really lands in the
    /// Recycle Bin, not in nothing. Ignored by default because it writes
    /// to the machine's real Trash; run it with `--ignored` when the
    /// delete path changes.
    #[test]
    #[ignore = "touches the real Trash"]
    fn a_trashed_file_can_be_found_in_the_trash() {
        use std::fs;
        let dir = std::env::temp_dir().join(format!("flsm-trashcheck-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let name = format!("hivo-trash-check-{}.txt", std::process::id());
        let file = dir.join(&name);
        fs::write(&file, b"recoverable").unwrap();

        #[allow(unused_mut)]
        let mut ctx = trash::TrashContext::default();
        #[cfg(target_os = "macos")]
        {
            use trash::macos::{DeleteMethod, TrashContextExtMacos};
            ctx.set_delete_method(DeleteMethod::NsFileManager);
        }
        ctx.delete_all(&[&file]).expect("delete_all");

        assert!(!file.exists(), "the file left its folder");
        let home = std::env::var("HOME").unwrap();
        let landed = Path::new(&home).join(".Trash").join(&name);
        assert!(landed.exists(), "it is in the Trash and can be put back");
        let _ = fs::remove_file(&landed);
        let _ = fs::remove_dir_all(&dir);
    }

    /// A leftover is a folder whose SONG is gone. FL's own folders are
    /// not songs and must never be offered for deletion, whatever they
    /// happen to hold — Projects/Backup is full of .flp files and
    /// Projects/Templates is the user's templates.
    /// The guard the whole Leftovers feature rests on. Each case here is
    /// a way the first version would have deleted something it must not.
    #[test]
    fn only_a_folder_inside_a_root_with_no_song_in_it_is_a_leftover() {
        use std::fs;
        let base = std::env::temp_dir().join(format!("flsm-guard-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let root = base.join("Projects");
        fs::create_dir_all(&root).unwrap();
        let scope = crate::scope::Scope::from_settings(&crate::models::Settings {
            watched_folders: vec![root.to_string_lossy().to_string()],
            ..Default::default()
        });

        // A live song, and the folders inside it.
        let song = root.join("Ocean");
        fs::create_dir_all(song.join("Audio")).unwrap();
        fs::write(song.join("Ocean.flp"), b"x").unwrap();
        fs::write(song.join("Audio").join("vocal take 1.wav"), b"a").unwrap();

        // THE dangerous one: a live song's own Audio/ sits under a root and
        // holds no project, so "somewhere under a root" accepted it and the
        // takes went to the Trash with it.
        assert!(!is_leftover_folder(&scope, &song.join("Audio")), "a live song's Audio/ is not a leftover");
        assert!(!is_leftover_folder(&scope, &song), "a folder with a project in it is not a leftover");

        // The root itself, and anything outside it.
        assert!(!is_leftover_folder(&scope, &root));
        assert!(!is_leftover_folder(&scope, &base));

        // FL's own folders, whatever they hold.
        for name in ["Backup", "Templates", "Presets"] {
            let d = root.join(name);
            fs::create_dir_all(&d).unwrap();
            fs::write(d.join("note.txt"), b"x").unwrap();
            assert!(!is_leftover_folder(&scope, &d), "{name}");
        }

        // What a deleted song actually leaves: a direct child, no song in it.
        let left = root.join("Ocean copy");
        fs::create_dir_all(left.join("Audio")).unwrap();
        fs::write(left.join("Ocean.mp3"), b"mix").unwrap();
        assert!(is_leftover_folder(&scope, &left), "this is the one to offer");

        let _ = fs::remove_dir_all(&base);
    }

    /// The tree people actually have.
    ///
    /// A leftover used to have to sit DIRECTLY inside a linked folder, so
    /// in `Beats/2026/Trap/Envy/` none was ever reachable: Hivo listed
    /// `Beats`, saw that `2026` still held songs, and stopped. The screen
    /// found nothing for anyone whose folders are not flat — which is the
    /// case it exists for, and the report that it "still does the same
    /// thing" after a delete left a folder behind.
    #[test]
    fn a_leftover_is_found_deep_in_a_nested_tree() {
        use std::fs;
        let base = std::env::temp_dir().join(format!("flsm-nested-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let root = base.join("Beats");
        let scope = crate::scope::Scope::from_settings(&crate::models::Settings {
            watched_folders: vec![root.to_string_lossy().to_string()],
            ..Default::default()
        });

        // A live song four levels down, with its own takes folder.
        let live = root.join("2026").join("Trap").join("Rush");
        fs::create_dir_all(live.join("Audio")).unwrap();
        fs::write(live.join("Rush.flp"), b"x").unwrap();
        fs::write(live.join("Audio").join("take.wav"), b"a").unwrap();

        // Its neighbour, whose project is gone but whose mixdown is not.
        let left = root.join("2026").join("Trap").join("Envy");
        fs::create_dir_all(left.join("Stems")).unwrap();
        fs::write(left.join("Envy.mp3"), b"mix").unwrap();

        // A BandLab sketch: a song with no project file at all.
        let sketch = root.join("2026").join("Trap").join("Night Run");
        fs::create_dir_all(sketch.join("BandLab")).unwrap();
        fs::create_dir_all(sketch.join("Notes")).unwrap();
        fs::write(sketch.join("BandLab").join("Night Run.mp3"), b"a").unwrap();
        fs::write(sketch.join("Notes").join("words.txt"), b"x").unwrap();

        assert!(is_leftover_folder(&scope, &left), "the orphan deep in the tree is found");

        // Everything the walk passes through on the way to it.
        assert!(!is_leftover_folder(&scope, &root), "the linked folder itself");
        assert!(!is_leftover_folder(&scope, &root.join("2026")), "a folder that still holds songs");
        assert!(!is_leftover_folder(&scope, &root.join("2026").join("Trap")), "nor the one below it");

        // The live song and everything belonging to it, four levels down.
        assert!(!is_leftover_folder(&scope, &live), "a folder with a project in it");
        assert!(!is_leftover_folder(&scope, &live.join("Audio")), "a live song's takes, deep in the tree");

        // The sketch is a song too, and its folders belong to it.
        assert!(!is_leftover_folder(&scope, &sketch), "a BandLab sketch is a song");
        assert!(!is_leftover_folder(&scope, &sketch.join("Notes")), "a folder inside a sketch song");
        assert!(!is_leftover_folder(&scope, &sketch.join("BandLab")), "the sketch's own audio");

        // The walk offers the orphan whole, and offers it once.
        let mut found = Vec::new();
        collect_leftovers(&scope, &root, 0, &mut found);
        let paths: Vec<String> = found.iter().map(|k| k.path.clone()).collect();
        assert_eq!(paths, vec![left.to_string_lossy().to_string()], "exactly the orphan, not its Stems/ as well");

        let _ = fs::remove_dir_all(&base);
    }

    /// A song whose project sits in a SUBFOLDER of its own folder, which
    /// is how Reaper, Studio One and plenty of FL users file things.
    #[test]
    fn a_live_songs_takes_are_never_offered_when_its_project_is_in_a_subfolder() {
        use std::fs;
        let base = std::env::temp_dir().join(format!("flsm-sib-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let root = base.join("Beats");
        let scope = crate::scope::Scope::from_settings(&crate::models::Settings {
            watched_folders: vec![root.to_string_lossy().to_string()],
            ..Default::default()
        });
        let song = root.join("Envy");
        fs::create_dir_all(song.join("Project")).unwrap();
        fs::create_dir_all(song.join("Vocals")).unwrap();
        fs::write(song.join("Project").join("Envy.flp"), b"x").unwrap();
        fs::write(song.join("Vocals").join("take1.wav"), b"a").unwrap();

        assert!(!is_leftover_folder(&scope, &song.join("Vocals")), "these are a LIVE song's vocal takes");
        let _ = fs::remove_dir_all(&base);
    }

    /// Linking a song's own folder, on its own or as well as the library
    /// around it. The rule used to start its walk at the NEAREST linked
    /// folder, so when that folder was the song itself there was nothing
    /// between it and the song's `Vocals/` left to check.
    #[test]
    fn linking_a_single_songs_folder_does_not_expose_its_takes() {
        use std::fs;
        let base = std::env::temp_dir().join(format!("flsm-roots-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let library = base.join("Beats");
        let song = library.join("2026").join("Envy");
        fs::create_dir_all(song.join("Vocals")).unwrap();
        fs::write(song.join("Envy.flp"), b"x").unwrap();
        fs::write(song.join("Vocals").join("take1.wav"), b"a").unwrap();
        // A second song, so the library is not a one-song folder.
        let other = library.join("2026").join("Rush");
        fs::create_dir_all(&other).unwrap();
        fs::write(other.join("Rush.flp"), b"x").unwrap();

        // Both the library AND the song's own folder are linked.
        let nested = crate::scope::Scope::from_settings(&crate::models::Settings {
            watched_folders: vec![library.to_string_lossy().to_string(), song.to_string_lossy().to_string()],
            ..Default::default()
        });
        assert!(!is_leftover_folder(&nested, &song.join("Vocals")), "a live song's takes, with its folder linked too");

        // Only the song's folder is linked: everything in it is the song's.
        let alone = crate::scope::Scope::from_settings(&crate::models::Settings {
            watched_folders: vec![song.to_string_lossy().to_string()],
            ..Default::default()
        });
        assert!(!is_leftover_folder(&alone, &song.join("Vocals")), "the linked folder is the song itself");

        let _ = fs::remove_dir_all(&base);
    }

    /// What a compare says, and what it must not claim.
    #[test]
    fn a_compare_reports_what_moved_and_nothing_else() {
        // Case and surrounding space are noise, not a change.
        let (gone, added) = moved(
            &["Serum".into(), "  FabFilter Pro-Q 3 ".into(), "Sytrus".into()],
            &["serum".into(), "FabFilter Pro-Q 3".into(), "Vital".into()],
        );
        assert_eq!(gone, vec!["Sytrus".to_string()], "only what is really gone");
        assert_eq!(added, vec!["Vital".to_string()], "and only what is really new");
        // Reported as they were written, not as they were folded.
        let (gone, _) = moved(&["Sytrus XL".into()], &[]);
        assert_eq!(gone, vec!["Sytrus XL".to_string()]);

        // A sample is its file name: the stored path is long, and a sample
        // that merely moved on disk is not a change to the song.
        assert_eq!(
            sample_names(&[
                String::from(r"%FLStudioFactoryData%\Data\Patches\Packs\Basic 808 Kick.wav"),
                String::from("/Users/x/Samples/vox take 3.wav"),
                String::new(),
            ]),
            vec!["Basic 808 Kick.wav".to_string(), "vox take 3.wav".to_string()],
        );
        let moved_on_disk = moved(
            &sample_names(&[String::from("D:/old/vox take 3.wav")]),
            &sample_names(&[String::from("/new/place/vox take 3.wav")]),
        );
        assert_eq!(moved_on_disk, (vec![], vec![]), "the same sample from a new folder is not a change");
    }

    /// A symlink inside a root pointed the delete anywhere on the disk,
    /// because the root test compared paths as text.
    #[cfg(unix)]
    #[test]
    fn a_symlink_cannot_walk_the_delete_out_of_the_root() {
        use std::fs;
        let base = std::env::temp_dir().join(format!("flsm-escape-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let root = base.join("Projects");
        let outside = base.join("Documents").join("Taxes");
        fs::create_dir_all(&root).unwrap();
        fs::create_dir_all(&outside).unwrap();
        fs::write(outside.join("2026.pdf"), b"x").unwrap();
        std::os::unix::fs::symlink(base.join("Documents"), root.join("shortcut")).unwrap();

        let scope = crate::scope::Scope::from_settings(&crate::models::Settings {
            watched_folders: vec![root.to_string_lossy().to_string()],
            ..Default::default()
        });
        assert!(
            !is_leftover_folder(&scope, &root.join("shortcut").join("Taxes")),
            "it resolves outside the root, so it is not ours to delete"
        );

        let _ = fs::remove_dir_all(&base);
    }

    /// A song is not only a project file, and an unreadable folder is not
    /// an empty one. Both were wrong, and both end in a deleted song.
    #[test]
    fn a_bandlab_sketch_counts_as_a_song() {
        use std::fs;
        let root = std::env::temp_dir().join(format!("flsm-sketch-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);

        // The scanner lists this as a song (sketch_of): BandLab audio and
        // no project file. Judging by extension called it empty.
        let sketch = root.join("Night Run");
        fs::create_dir_all(sketch.join("BandLab")).unwrap();
        fs::write(sketch.join("BandLab").join("Night Run.m4a"), b"audio").unwrap();
        assert!(holds_a_song(&sketch), "a sketch is a song, not a leftover");

        // The same audio outside a BandLab folder is just a file.
        let leftover = root.join("Ocean copy");
        fs::create_dir_all(leftover.join("Audio")).unwrap();
        fs::write(leftover.join("Audio").join("take 1.wav"), b"a").unwrap();
        fs::write(leftover.join("Ocean.mp3"), b"mix").unwrap();
        assert!(!holds_a_song(&leftover));

        let _ = fs::remove_dir_all(&root);
    }

    #[cfg(unix)]
    #[test]
    fn an_unreadable_folder_counts_as_holding_a_song() {
        use std::fs;
        use std::os::unix::fs::PermissionsExt;
        let root = std::env::temp_dir().join(format!("flsm-unreadable-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let song = root.join("Locked");
        fs::create_dir_all(song.join("inner")).unwrap();
        fs::write(song.join("inner").join("Deep.flp"), b"x").unwrap();
        // Hide the project behind a directory that cannot be listed.
        fs::set_permissions(song.join("inner"), fs::Permissions::from_mode(0o000)).unwrap();

        let held = holds_a_song(&song);
        // Put it back before asserting, so a failure still cleans up.
        let _ = fs::set_permissions(song.join("inner"), fs::Permissions::from_mode(0o755));
        assert!(held, "what cannot be read is not known to be empty");

        // A folder that does not exist cannot be listed either.
        assert!(holds_a_song(&root.join("gone")));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_folder_still_holding_a_project_is_not_a_leftover() {
        use std::fs;
        let root = std::env::temp_dir().join(format!("flsm-orphans-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);

        // A song: its project file is right there.
        let song = root.join("Ocean");
        fs::create_dir_all(&song).unwrap();
        fs::write(song.join("Ocean.flp"), b"x").unwrap();
        assert!(holds_a_song(&song));

        // The same folder after its song was deleted, still holding the
        // takes recorded into it. This is the one to offer.
        let left = root.join("Ocean copy");
        fs::create_dir_all(left.join("Audio")).unwrap();
        fs::write(left.join("Ocean.mp3"), b"mix").unwrap();
        fs::write(left.join("Audio").join("take 1.wav"), b"a").unwrap();
        assert!(!holds_a_song(&left));

        // A project nested deeper still counts: not a leftover.
        let nested = root.join("Nested");
        fs::create_dir_all(nested.join("inner")).unwrap();
        fs::write(nested.join("inner").join("Deep.flp"), b"x").unwrap();
        assert!(holds_a_song(&nested));

        // FL's own folders are excluded by name, before anything is read.
        for name in ["Backup", "backup", "Templates", "Presets"] {
            assert!(FL_OWN_FOLDERS.contains(&name.to_lowercase().as_str()), "{name}");
        }

        let _ = fs::remove_dir_all(&root);
    }

    /// What a delete leaves behind is reported, not taken. The counting
    /// is what the user is shown before deciding, so it has to be right
    /// about what counts as a real file.
    #[test]
    fn leftovers_are_counted_without_the_os_litter() {
        use std::fs;
        let dir = std::env::temp_dir().join(format!("flsm-leftovers-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("Audio")).unwrap();
        fs::write(dir.join("Ocean.mp3"), b"mix").unwrap();
        fs::write(dir.join(".DS_Store"), b"x").unwrap();
        fs::write(dir.join("Audio").join("take 1.wav"), b"a").unwrap();
        fs::write(dir.join("Audio").join("take 2.wav"), b"a").unwrap();

        let (mut examples, mut count) = (Vec::new(), 0);
        real_files(&dir, &mut examples, &mut count);
        assert_eq!(count, 3, "the mixdown and both takes, never the .DS_Store");
        assert!(examples.iter().any(|e| e == "Ocean.mp3"));
        assert!(!examples.iter().any(|e| e == ".DS_Store"));

        let _ = fs::remove_dir_all(&dir);
    }

    /// The song's folder follows it into the Trash, but only when taking
    /// the song leaves nothing real behind. Getting this wrong deletes a
    /// folder someone still wanted, so each case is pinned.
    #[test]
    fn a_folder_follows_its_song_only_when_nothing_real_is_left() {
        use std::fs;
        let root = std::env::temp_dir().join(format!("flsm-emptydir-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);

        // Nothing at all, and nothing but the OS's own litter.
        let bare = root.join("bare");
        fs::create_dir_all(&bare).unwrap();
        assert!(folder_holds_nothing(&bare));
        fs::write(bare.join(".DS_Store"), b"x").unwrap();
        assert!(folder_holds_nothing(&bare), "litter does not keep a folder alive");

        // An empty Backup folder is still nothing: backups went with the song.
        let nested = root.join("nested");
        fs::create_dir_all(nested.join("Backup")).unwrap();
        assert!(folder_holds_nothing(&nested));

        // Anything real keeps it: an exported mixdown, which is deliberately
        // never deleted, is exactly the case that must keep its folder.
        let keep = root.join("keep");
        fs::create_dir_all(keep.join("Renders")).unwrap();
        fs::write(keep.join("Renders").join("Ocean.wav"), b"audio").unwrap();
        assert!(!folder_holds_nothing(&keep));

        // A folder that cannot be read counts as not empty: the one mistake
        // here that cannot be undone is deleting what could not be listed.
        assert!(!folder_holds_nothing(&root.join("does-not-exist")));

        let _ = fs::remove_dir_all(&root);
    }

    /// Deleting a song is the one thing here that destroys work, so the
    /// guard is pinned rather than trusted: only a file the last scan
    /// listed as a project, named safely, and a real file on disk.
    #[test]
    fn deleting_a_song_refuses_anything_the_scan_did_not_list() {
        use std::fs;
        let dir = std::env::temp_dir().join(format!("flsm-delguard-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let song = dir.join("Envy.flp");
        fs::write(&song, b"x").unwrap();
        let listed = |p: &std::path::Path| p == song;

        assert!(may_trash_project(&song, listed), "a listed project is deletable");

        // Not listed by the scan: the webview cannot name its own target.
        let stranger = dir.join("Secret.flp");
        fs::write(&stranger, b"x").unwrap();
        assert!(!may_trash_project(&stranger, listed));

        // Listed but gone, and a directory that shares the name.
        assert!(!may_trash_project(&dir.join("Missing.flp"), |_| true));
        let folder = dir.join("Folder.flp");
        fs::create_dir_all(&folder).unwrap();
        assert!(!may_trash_project(&folder, |_| true));

        // Names that break out of a quoted string. The files are real, so
        // it is the NAME rule refusing them and not a missing file.
        for bad in [r#"a"b.flp"#, r"a\b.flp"] {
            let odd = dir.join(bad);
            if fs::write(&odd, b"x").is_ok() {
                assert!(!may_trash_project(&odd, |_| true), "{bad}");
            }
        }
        assert!(!may_trash_project(&dir.join("..").join("Envy.flp"), |_| true));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn trash_refuses_real_projects() {
        for p in ["D:\\Projects\\Envy\\Envy.flp", "/m/Wave Project/Wave.als", "/m/Tide/Tide.rpp", "/m/Fade/Fade.cpr", "/m/Envy/Backup/cover.png"] {
            let result = tauri::async_runtime::block_on(trash_listed(vec![p.to_string()], None, |_| true));
            assert!(result.is_err(), "{p}");
        }
        // One real project in the batch refuses the whole batch.
        let mixed = vec!["/m/Tide/Tide.rpp-bak".to_string(), "/m/Tide/Tide.rpp".to_string()];
        assert!(tauri::async_runtime::block_on(trash_listed(mixed, None, |_| true)).is_err());
    }

    #[test]
    fn trash_needs_a_listed_plain_backup_file() {
        let dir = std::env::temp_dir().join(format!("flsm-trash-guard-{}", std::process::id()));
        // A real project inside a linked root that happens to be called "Backup".
        let real = dir.join("Backup").join("Envy").join("Envy.flp");
        let backup = dir.join("Backup").join("Envy").join("Backup").join("Envy (overwritten at 16h12).flp");
        let folder = dir.join("Tide").join("old.bak");
        fs::create_dir_all(backup.parent().unwrap()).unwrap();
        fs::create_dir_all(&folder).unwrap();
        fs::write(&real, b"my work").unwrap();
        fs::write(&backup, b"old").unwrap();
        let only_backup = |p: &Path| p == backup;
        let anything = |_: &Path| true;

        assert!(may_trash(&backup, only_backup));
        // Name heuristics alone pass for the real project; the scan list doesn't.
        assert!(daws::is_backup_file(&real));
        assert!(!may_trash(&real, only_backup));
        // `..` back out of a backup folder, a directory named like a backup.
        let sneaky = backup.parent().unwrap().join("..").join("Envy.flp");
        assert!(!may_trash(&sneaky, anything));
        assert!(!may_trash(&folder, anything));
        // Never-scanned paths are refused by the real command.
        let b = backup.to_string_lossy().to_string();
        assert!(tauri::async_runtime::block_on(trash_listed(vec![b], Some(true), |_| true)).is_err());
        assert_eq!(fs::read(&backup).unwrap(), b"old");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn trash_accepts_every_daws_backups() {
        let dir = std::env::temp_dir().join(format!("flsm-trash-{}", std::process::id()));
        let files = [
            "Envy/Backup/Envy (overwritten at 16h12).flp",
            "Wave Project/Backup/Wave [2026-10-12 143005].als",
            "Tide/Tide.rpp-bak",
            "Fade/Fade-01.bak",
            "Rush/Session File Backups/Rush.bak.001.ptx",
            "Glow/History/Glow (2).song",
        ];
        let paths: Vec<String> = files
            .iter()
            .map(|rel| {
                let p = dir.join(rel);
                fs::create_dir_all(p.parent().unwrap()).unwrap();
                fs::write(&p, b"x").unwrap();
                p.to_string_lossy().to_string()
            })
            .collect();
        for p in &paths {
            assert!(daws::is_backup_file(Path::new(p)), "{p}");
        }
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn duplicates_keep_the_projects_extension() {
        let dir = std::env::temp_dir().join(format!("flsm-dup-als-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let src = dir.join("Wave.als");
        fs::write(&src, b"gz bytes").unwrap();
        let s = src.to_string_lossy().to_string();
        let v2 = duplicate(s.clone(), "Wave v2".into()).unwrap();
        assert!(v2.ends_with("Wave v2.als"), "{v2}");
        assert_eq!(fs::read(&v2).unwrap(), b"gz bytes");
        assert!(duplicate(s, "Wave v2".into()).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn restores_ableton_reaper_and_cubase_backups_as_projects() {
        let dir = std::env::temp_dir().join(format!("flsm-restore-daws-{}", std::process::id()));
        let w = |rel: &str, bytes: &[u8]| {
            let p = dir.join(rel);
            fs::create_dir_all(p.parent().unwrap()).unwrap();
            fs::write(&p, bytes).unwrap();
            p.to_string_lossy().to_string()
        };
        let wave = w("Wave Project/Wave.als", b"current");
        let wave_bak = w("Wave Project/Backup/Wave [2026-10-12 143005].als", b"old");
        let tide = w("Tide/Tide.rpp", b"current");
        let tide_bak = w("Tide/Tide.rpp-bak", b"old");
        let fade = w("Fade/Fade.cpr", b"current");
        let fade_bak = w("Fade/Fade-01.bak", b"old");

        let restored = restore(wave_bak.clone(), wave.clone()).unwrap();
        assert!(restored.ends_with(&format!("Wave Project{}Wave - restored.als", std::path::MAIN_SEPARATOR)), "{restored}");
        assert_eq!(fs::read(&restored).unwrap(), b"old");
        let again = restore(wave_bak, wave.clone()).unwrap();
        assert!(again.ends_with("Wave - restored (2).als"), "{again}");

        let restored = restore(tide_bak, tide).unwrap();
        assert!(restored.ends_with("Tide - restored.rpp"), "{restored}");
        let restored = restore(fade_bak, fade).unwrap();
        assert!(restored.ends_with("Fade - restored.cpr"), "{restored}");

        assert_eq!(fs::read(&wave).unwrap(), b"current");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn trash_refuses_names_that_could_break_out_of_a_script() {
        let dir = std::env::temp_dir().join(format!("flsm-trash-names-{}", std::process::id()));
        let backup_dir = dir.join("Envy").join("Backup");
        fs::create_dir_all(&backup_dir).unwrap();
        let anything = |_: &Path| true;
        let normal = backup_dir.join("Envy (overwritten at 16h12).flp");
        fs::write(&normal, b"x").unwrap();
        assert!(may_trash(&normal, anything));
        for name in [
            "x\" & (do shell script \"touch /tmp/pwned\") & \".flp",
            "Envy\\(overwritten at 16h12).flp",
            "Envy (overwritten\nat 16h12).flp",
        ] {
            let p = backup_dir.join(name);
            // Some of these names can't exist on every filesystem; the guard refuses them regardless.
            let _ = fs::write(&p, b"x");
            assert!(!may_trash(&p, anything), "{name:?}");
        }
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn backups_on_a_removable_or_network_drive_need_an_explicit_ok() {
        let listed = |_: &Path| true;
        // Real files; the volume rule is mocked (the "USB" folder is a drive
        // without a Recycle Bin).
        let dir = std::env::temp_dir().join(format!("flsm-trash-volume-{}", std::process::id()));
        let usb = dir.join("USB").join("Envy").join("Backup").join("Envy (overwritten at 16h12).flp");
        let local = dir.join("Local").join("Tide").join("Tide.rpp-bak");
        for f in [&usb, &local] {
            fs::create_dir_all(f.parent().unwrap()).unwrap();
            fs::write(f, b"x").unwrap();
        }
        let both = vec![usb.to_string_lossy().to_string(), local.to_string_lossy().to_string()];
        let on_usb = |p: &Path| p.starts_with(dir.join("USB"));
        assert!(check_cleanup(&both, false, listed, on_usb).unwrap_err().contains("permanently"));
        assert!(check_cleanup(&both, true, listed, on_usb).is_ok());
        assert!(check_cleanup(&both[1..], false, listed, on_usb).is_ok());
        // The temp folder is on a local disk: the real detector agrees.
        assert!(!may_delete_permanently(&local));
        assert!(backups_on_risky_volumes(vec![local.to_string_lossy().to_string()]).is_empty());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn new_songs_and_templates_stay_inside_settings() {
        let f = crate::scope::tests::fixture("create");
        let s = |p: &Path| p.to_string_lossy().to_string();
        // Parent folder: a linked folder only.
        assert!(f.scope.folder_in_roots(&s(&f.root)).is_ok());
        assert!(f.scope.folder_in_roots(&s(&f.outside)).is_err());
        assert!(f.scope.folder_in_roots(&s(&f.root.join("..").join("Elsewhere"))).is_err());
        // Template: an .flp from a linked folder (no FL Studio set here).
        assert!(check_template(&f.scope, None, &s(&f.root.join("Envy").join("Envy.flp"))).is_ok());
        assert!(check_template(&f.scope, None, &s(&f.outside.join("Other.flp"))).is_err(), "outside");
        assert!(check_template(&f.scope, None, &s(&f.outside.join("secret.txt"))).is_err(), "not an .flp");
        assert!(check_template(&f.scope, None, &s(&f.root.join("Wave Project").join("Wave.als"))).is_err(), "not FL");
        // Restore: only a backup the scan listed.
        assert!(!crate::scanner::is_listed_backup(&f.outside.join("secret.txt")));
    }
}
