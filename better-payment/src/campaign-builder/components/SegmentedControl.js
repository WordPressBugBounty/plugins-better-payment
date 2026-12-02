import { useRef } from '@wordpress/element';
import { nextRadioIndex } from '../ai/ChoiceGroup';

/**
 * A single choice among a few short options, drawn as one row of segments.
 *
 * A real radio group for assistive tech and the keyboard: `role="radiogroup"`,
 * `aria-checked`, a roving tabindex (only the chosen segment is a tab stop) and
 * the arrow keys, Home and End, which move the choice as they move focus.
 *
 * @param {Object}   props
 * @param {string}   props.id         Id of the group.
 * @param {string}   props.labelledBy Id of the element that names the group.
 * @param {Array}    props.options    `{ value, label }` items.
 * @param {string}   props.value      The chosen value.
 * @param {Function} props.onChange   Called with the new value.
 * @return {JSX.Element} The group.
 */
export default function SegmentedControl( {
	id,
	labelledBy,
	options,
	value,
	onChange,
} ) {
	const buttons = useRef( [] );
	const chosen = options.findIndex( ( option ) => option.value === value );

	const onKeyDown = ( event ) => {
		const next = nextRadioIndex( chosen, event.key, options.length );
		if ( next < 0 ) {
			return;
		}
		event.preventDefault();
		onChange( options[ next ].value );
		buttons.current[ next ]?.focus();
	};

	return (
		<div
			id={ id }
			className="bp-cb-segmented"
			role="radiogroup"
			aria-labelledby={ labelledBy }
			data-value={ value }
		>
			{ options.map( ( option, index ) => {
				const checked = index === chosen;
				return (
					<button
						key={ option.value }
						ref={ ( el ) => {
							buttons.current[ index ] = el;
						} }
						type="button"
						role="radio"
						aria-checked={ checked }
						// With nothing chosen the first segment takes the tab stop.
						tabIndex={
							checked || ( chosen < 0 && index === 0 ) ? 0 : -1
						}
						className={ `bp-cb-segmented__option${
							checked ? ' is-checked' : ''
						}` }
						data-value={ option.value }
						onClick={ () => onChange( option.value ) }
						onKeyDown={ onKeyDown }
					>
						{ option.label }
					</button>
				);
			} ) }
		</div>
	);
}
