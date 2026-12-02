/**
 * Which side of its field a dropdown opens on (the calendar, the currency list).
 *
 * Under the field when it fits there. Above it when it does not fit under but
 * does above. When it fits on neither side it opens under and the caller
 * scrolls the view to it: a panel that starts under the field reads top to
 * bottom, and scrolling down to it is the natural move.
 *
 * @param {Object} args
 * @param {number} args.below  Free space under the field, to the view's bottom edge.
 * @param {number} args.above  Free space over the field, to the view's top edge.
 * @param {number} args.height The dropdown's height.
 * @param {number} args.gap    Space kept between the dropdown and the edges.
 * @return {{side: 'below'|'above', scroll: number}} The side, and how far the view must scroll down for it to be in sight (0 when it already is).
 */
export function dropSide( { below, above, height, gap = 12 } ) {
	const needed = height + gap;

	if ( below >= needed ) {
		return { side: 'below', scroll: 0 };
	}
	if ( above >= needed ) {
		return { side: 'above', scroll: 0 };
	}

	return { side: 'below', scroll: Math.ceil( needed - below ) };
}

/**
 * Measure a field inside its scrolling view and place its dropdown.
 *
 * @param {Element} field The element the dropdown hangs off.
 * @param {Element} panel The dropdown.
 * @param {Element} view  The scrolling view both are in.
 * @return {{side: 'below'|'above', scroll: number}} See dropSide().
 */
export function placeDropdown( field, panel, view ) {
	const box = field.getBoundingClientRect();
	const frame = view.getBoundingClientRect();

	return dropSide( {
		below: frame.bottom - box.bottom,
		above: box.top - frame.top,
		height: panel.offsetHeight,
	} );
}
