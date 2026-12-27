// Tests assert the English strings. Without this they follow the system
// language (Node 21+ exposes navigator.languages), so they failed on a
// French computer. A test that needs French pins it itself.
import { setUiLang } from "./lib/crewMessages";

setUiLang("en");
