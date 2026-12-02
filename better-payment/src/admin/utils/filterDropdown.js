/**
 * The pure half of `components/FilterDropdown.js`.
 */

/**
 * What a filter's button reads: the chosen option's label, or the filter's own
 * name while "All" (or nothing the list holds) is chosen.
 *
 * The button shows it on one line, cut with an ellipsis when it is long (a
 * campaign title), and carries the whole text as its tooltip.
 *
 * @param {Array<{label: string, value: string}>} options The filter's options.
 * @param {string}                                value   The chosen value.
 * @param {string}                                label   The filter's name ("Campaign").
 * @return {string} The text.
 */
export function filterDisplayLabel( options, value, label ) {
	const chosen = ( options ?? [] ).find(
		( option ) => option.value === value
	);

	return chosen?.label === 'All' ? label : chosen?.label || label;
}
