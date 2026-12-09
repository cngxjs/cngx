/**
 * `true` when no element claims focus: `null`, `undefined`, `<body>` or
 * `<html>`. `document.activeElement` reports `<body>` when nothing is
 * focused, `<html>` when the document element itself holds focus or there is
 * no body, and `null` without a document element (HTML spec, `activeElement`
 * getter); none is a meaningful restore or claim target.
 *
 * The unclaimed half of the "focus lost" rule every restore and claim path
 * reads: focus counts as lost when it is unclaimed or sits inside the surface
 * that is closing. The containment half stays at each site, since the surface
 * differs (a host, a popover element, a menu chain, a chip strip). Read by
 * the menu focus stack, the hotkey registry, `CngxFocusRestore`,
 * `CngxRovingTabindex`, the popover sheet and trigger, `CngxAsync`,
 * `CngxCopyText`, the select panel lifecycle, the reorderable multi-select
 * and the stepper footer.
 *
 * ```ts
 * const active = doc.activeElement;
 * if (isUnclaimedFocus(active, doc) || host.contains(active)) {
 *   restoreFocus();
 * }
 * ```
 *
 * @param el The candidate, typically `document.activeElement` or an event
 *   target. Any value that is not the document's body or root element and
 *   not `null` / `undefined` counts as claimed.
 * @param doc The document `el` belongs to.
 *
 * @internal
 */
export function isUnclaimedFocus(el: unknown, doc: Document): boolean {
  return el === null || el === undefined || el === doc.body || el === doc.documentElement;
}
