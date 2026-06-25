import { Injectable, signal } from "@angular/core";

@Injectable({ providedIn: "root" })
export class LangService {
  lang = signal<"en" | "es">("en");
  setLang(l: "en" | "es") { this.lang.set(l); }
}