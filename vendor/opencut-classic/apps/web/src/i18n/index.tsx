"use client";

import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
	type ReactNode,
} from "react";
import { EN, matchPattern } from "./dictionary";

export type Lang = "es" | "en";

const STORAGE_KEY = "elite-lang";
const TRANSLATABLE_ATTRS = ["placeholder", "title", "aria-label", "alt"] as const;
const SKIPPED_TAGS = new Set([
	"SCRIPT",
	"STYLE",
	"CODE",
	"PRE",
	"TEXTAREA",
	"KBD",
	"SAMP",
]);
const SKIPPED_SELECTOR =
	'[contenteditable=""],[contenteditable="true"],[translate="no"],[data-i18n-skip]';

type I18nValue = { lang: Lang; setLang: (lang: Lang) => void };

const I18nContext = createContext<I18nValue>({ lang: "es", setLang: () => {} });

export function useI18n(): I18nValue {
	return useContext(I18nContext);
}

function detectLang(): Lang {
	try {
		const stored = window.localStorage.getItem(STORAGE_KEY);
		if (stored === "es" || stored === "en") return stored;
	} catch {
		// storage unavailable
	}
	try {
		const languages =
			navigator.languages && navigator.languages.length > 0
				? navigator.languages
				: [navigator.language || "es"];
		return languages[0]?.toLowerCase().startsWith("es") ? "es" : "en";
	} catch {
		return "es";
	}
}

const normalize = (value: string) => value.replace(/\s+/g, " ").trim();

export function translateTextValue(value: string): string | null {
	const core = normalize(value);
	if (!core) return null;
	let translated: string | undefined | null = EN[core];
	if (translated === undefined) translated = matchPattern(core);
	if (translated === undefined || translated === null || translated === core) {
		return null;
	}
	const lead = /^\s*/.exec(value)?.[0] ?? "";
	const trail = /\s*$/.exec(value)?.[0] ?? "";
	return `${lead}${translated}${trail}`;
}

type TextRecord = { original: string; translated: string };
type AttrRecord = { original: string; translated: string };

const textRecords = new Map<Text, TextRecord>();
const attrRecords = new Map<Element, Map<string, AttrRecord>>();
let titleRecord: TextRecord | null = null;
let observer: MutationObserver | null = null;

function isInsideSkippedSubtree(element: Element | null): boolean {
	let current: Element | null = element;
	while (current && current !== document.documentElement) {
		if (SKIPPED_TAGS.has(current.tagName)) return true;
		if (current.matches?.(SKIPPED_SELECTOR)) return true;
		current = current.parentElement;
	}
	return false;
}

function translateTextNode(node: Text): void {
	const value = node.nodeValue ?? "";
	if (!value.trim()) return;
	const existing = textRecords.get(node);
	if (existing && value === existing.translated) return;
	const translated = translateTextValue(value);
	if (translated === null) return;
	textRecords.set(node, { original: value, translated });
	node.nodeValue = translated;
}

function translateAttr(element: Element, name: string): void {
	const value = element.getAttribute(name);
	if (!value || !value.trim()) return;
	let records = attrRecords.get(element);
	if (records && records.get(name)?.translated === value) return;
	const translated = translateTextValue(value);
	if (translated === null) return;
	if (!records) {
		records = new Map();
		attrRecords.set(element, records);
	}
	records.set(name, { original: value, translated });
	element.setAttribute(name, translated);
}

function translateElement(element: Element): void {
	if (isInsideSkippedSubtree(element)) return;
	for (const name of TRANSLATABLE_ATTRS) translateAttr(element, name);
	for (const child of Array.from(element.childNodes)) translateNode(child);
}

function translateNode(node: Node): void {
	if (node.nodeType === Node.TEXT_NODE) {
		const parent = node.parentElement;
		if (!parent || isInsideSkippedSubtree(parent)) return;
		translateTextNode(node as Text);
		return;
	}
	if (node.nodeType === Node.ELEMENT_NODE) {
		translateElement(node as Element);
	}
}

function translateTitle(): void {
	if (titleRecord) return;
	const original = document.title;
	const translated = translateTextValue(original);
	if (translated === null) return;
	titleRecord = { original, translated };
	document.title = translated.trim();
}

function handleMutations(mutations: MutationRecord[]): void {
	for (const mutation of mutations) {
		if (mutation.type === "characterData") {
			const target = mutation.target as Text;
			if (!target.parentElement || isInsideSkippedSubtree(target.parentElement)) continue;
			translateTextNode(target);
		} else if (mutation.type === "attributes" && mutation.attributeName) {
			const target = mutation.target as Element;
			if (isInsideSkippedSubtree(target)) continue;
			if ((TRANSLATABLE_ATTRS as readonly string[]).includes(mutation.attributeName)) {
				translateAttr(target, mutation.attributeName);
			}
		} else if (mutation.type === "childList") {
			for (const added of Array.from(mutation.addedNodes)) translateNode(added);
		}
	}
	// Drop records created by our own writes so they do not loop.
	observer?.takeRecords();
}

function enableEnglish(): void {
	disableEnglish();
	translateTitle();
	translateElement(document.body);
	observer = new MutationObserver(handleMutations);
	observer.observe(document.body, {
		subtree: true,
		childList: true,
		characterData: true,
		attributes: true,
		attributeFilter: [...TRANSLATABLE_ATTRS],
	});
}

function disableEnglish(): void {
	observer?.disconnect();
	observer = null;
	for (const [node, record] of textRecords) {
		if (node.isConnected && node.nodeValue === record.translated) {
			node.nodeValue = record.original;
		}
	}
	textRecords.clear();
	for (const [element, records] of attrRecords) {
		if (!element.isConnected) continue;
		for (const [name, record] of records) {
			if (element.getAttribute(name) === record.translated) {
				element.setAttribute(name, record.original);
			}
		}
	}
	attrRecords.clear();
	if (titleRecord) {
		if (document.title === titleRecord.translated.trim()) {
			document.title = titleRecord.original;
		}
		titleRecord = null;
	}
}

export function I18nProvider({ children }: { children: ReactNode }) {
	const [lang, setLangState] = useState<Lang>("es");

	useEffect(() => {
		setLangState(detectLang());
	}, []);

	useEffect(() => {
		document.documentElement.lang = lang;
		if (lang === "en") enableEnglish();
		else disableEnglish();
	}, [lang]);

	useEffect(() => {
		return () => disableEnglish();
	}, []);

	const setLang = useCallback((next: Lang) => {
		try {
			window.localStorage.setItem(STORAGE_KEY, next);
		} catch {
			// storage unavailable
		}
		setLangState(next);
	}, []);

	const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
	return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function LanguageToggle({ className }: { className?: string }) {
	const { lang, setLang } = useI18n();
	const next: Lang = lang === "es" ? "en" : "es";
	const label = lang === "es" ? "Switch to English" : "Cambiar a español";
	return (
		<button
			type="button"
			data-i18n-skip
			onClick={() => setLang(next)}
			aria-label={label}
			title={label}
			className={
				className ??
				"inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-current/20 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-white/10"
			}
		>
			<span aria-hidden>🌐</span>
			<span>{lang === "es" ? "English" : "Español"}</span>
		</button>
	);
}
