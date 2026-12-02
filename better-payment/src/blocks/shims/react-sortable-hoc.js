/**
 * Stand-in for `react-sortable-hoc`.
 *
 * The controls package (src/controls, a submodule) imports `react-sortable-hoc`
 * in one file, `controls/sortable-control`. Version 2.0.0, the last one, calls
 * `ReactDOM.findDOMNode`, which React 19 removes, and Plugin Check reports the
 * built file for it (`react_removed_api`).
 *
 * No Better Payment block renders that control. Its only user is
 * `DynamicFormFieldControl`, which the controls index exports and nothing here
 * imports. So the package was in the vendors bundle only because the whole
 * controls library is built, and webpack.blocks.config.js now aliases it to
 * this file.
 *
 * Each higher-order component returns the component it was given. The list
 * renders and every other control in it works (click to edit, delete); only
 * drag-to-reorder is missing. If a block ever needs the sortable control, give
 * it real sorting first: `@dnd-kit` is already a dependency. The Jest test
 * reactSortableHocShim.test.js fails when a block starts using the control.
 *
 * The real fix belongs upstream in EssentialBlocks/controls.
 */

/**
 * A higher-order component that changes nothing.
 *
 * @param {Function} Component The component to wrap.
 * @return {Function} The same component.
 */
const passThrough = ( Component ) => Component;

export const SortableContainer = passThrough;
export const SortableElement = passThrough;
export const SortableHandle = passThrough;

// The package also exports each one in lower case.
export const sortableContainer = passThrough;
export const sortableElement = passThrough;
export const sortableHandle = passThrough;

/**
 * The package's (deprecated) `arrayMove`: a copy of the array with one item
 * moved. The original array is not changed.
 *
 * @param {Array}  array The list.
 * @param {number} from  Index of the item to move.
 * @param {number} to    Index to move it to.
 * @return {Array} The reordered copy.
 */
export function arrayMove( array, from, to ) {
	const copy = array.slice();
	copy.splice(
		to < 0 ? copy.length + to : to,
		0,
		copy.splice( from, 1 )[ 0 ]
	);
	return copy;
}
