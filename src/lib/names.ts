/** The surname, with its van, de and so on. Safe to use in the browser. */
export const surname = (name: string) => /(?:^|\s)((?:(?:van't|van|von|de|da|di|del|der|'t)\s+)*\S+)\s*$/i.exec(name)?.[1] ?? name;
