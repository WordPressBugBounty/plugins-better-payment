import {
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { filterOptions, nextOptionIndex } from '../utils/searchSelect';
import { placeDropdown } from '../utils/dropSide';

/**
 * A select with a search box, for a list too long to scan (currencies).
 *
 * The closed control is a button that names the choice. Open, it is a search
 * field over a listbox: typing narrows the list, the arrow keys, Home and End
 * move the highlight, Enter chooses, Escape and a click outside close it. Focus
 * stays in the search field while the highlight moves (`aria-activedescendant`),
 * and returns to the button when the list closes.
 *
 * The list opens under the button, or above it when only there is room
 * (`utils/dropSide.js`). It scrolls itself and, at need, the settings view,
 * never the window: that would carry the builder's top bar off the screen.
 *
 * @param {Object}   props
 * @param {string}   props.id          Id of the button (a `<label htmlFor>` names it).
 * @param {Array}    props.options     `{ value, label, search?, badge? }` items: `badge` leads the
 *                                     label, `search` is the text the search field matches.
 * @param {string}   props.value       The chosen value.
 * @param {Function} props.onChange    Called with the new value.
 * @param {boolean}  props.disabled    Not changeable.
 * @param {string}   props.searchLabel Accessible name and placeholder of the search field.
 * @param {string}   props.emptyText   Shown when the search keeps nothing.
 * @return {JSX.Element} The control.
 */
export default function SearchSelect( {
	id,
	options,
	value,
	onChange,
	disabled = false,
	searchLabel = __( 'Search', 'better-payment' ),
	emptyText = __( 'Nothing matches.', 'better-payment' ),
} ) {
	const [ open, setOpen ] = useState( false );
	const [ query, setQuery ] = useState( '' );
	const [ active, setActive ] = useState( -1 );
	const wrap = useRef( null );
	const trigger = useRef( null );
	const search = useRef( null );
	const list = useRef( null );

	const chosen = options.find( ( option ) => option.value === value );
	const shown = filterOptions( options, query );
	const listId = `${ id }-list`;
	const optionId = ( index ) => `${ id }-option-${ index }`;

	const close = ( refocus = true ) => {
		setOpen( false );
		setQuery( '' );
		if ( refocus ) {
			trigger.current?.focus();
		}
	};
	const choose = ( option ) => {
		if ( option && option.value !== value ) {
			onChange( option.value );
		}
		close();
	};
	const show = () => {
		setQuery( '' );
		setActive(
			Math.max(
				0,
				options.findIndex( ( option ) => option.value === value )
			)
		);
		setOpen( true );
	};

	// Where the list opens: under the button, or above it when there is no room
	// under and there is above; with room on neither side, under, and the view
	// scrolls to it. Before paint, so it never jumps.
	const [ above, setAbove ] = useState( false );
	useLayoutEffect( () => {
		if ( ! open ) {
			setAbove( false );
			return;
		}
		const panel = wrap.current?.querySelector(
			'.bp-cb-searchselect__panel'
		);
		const view = wrap.current?.closest( '.bp-cb-settings-view' );
		if ( ! panel || ! view || ! trigger.current ) {
			return;
		}
		const place = placeDropdown( trigger.current, panel, view );
		setAbove( place.side === 'above' );
		if ( place.scroll > 0 ) {
			view.scrollTo( { top: view.scrollTop + place.scroll } );
		}
	}, [ open ] );

	// Opened: the search field takes the keyboard.
	useEffect( () => {
		if ( ! open ) {
			return undefined;
		}
		search.current?.focus();

		const onDown = ( event ) => {
			if ( ! wrap.current?.contains( event.target ) ) {
				close( false );
			}
		};
		document.addEventListener( 'mousedown', onDown );
		return () => document.removeEventListener( 'mousedown', onDown );
		// `close` only sets state: it need not re-run this.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ open ] );

	// Keep the highlighted option in the list's own scroll.
	useEffect( () => {
		const box = list.current;
		const item = box?.querySelector( '.is-active' );
		if ( ! box || ! item ) {
			return;
		}
		if ( item.offsetTop < box.scrollTop ) {
			box.scrollTop = item.offsetTop;
		} else if (
			item.offsetTop + item.offsetHeight >
			box.scrollTop + box.clientHeight
		) {
			box.scrollTop =
				item.offsetTop + item.offsetHeight - box.clientHeight;
		}
	}, [ active, open, query ] );

	const onSearchKey = ( event ) => {
		switch ( event.key ) {
			case 'ArrowDown':
			case 'ArrowUp':
			case 'Home':
			case 'End':
				event.preventDefault();
				setActive( nextOptionIndex( active, event.key, shown.length ) );
				break;
			case 'Enter':
				event.preventDefault();
				if ( shown[ active ] ) {
					choose( shown[ active ] );
				}
				break;
			case 'Escape':
				event.preventDefault();
				event.stopPropagation();
				close();
				break;
			case 'Tab':
				close( false );
				break;
			default:
		}
	};

	return (
		<div
			className={ `bp-cb-searchselect${ open ? ' is-open' : '' }${
				above ? ' is-above' : ''
			}` }
			ref={ wrap }
		>
			<button
				ref={ trigger }
				id={ id }
				type="button"
				className="bp-cb-searchselect__trigger"
				aria-haspopup="listbox"
				aria-expanded={ open }
				aria-controls={ open ? listId : undefined }
				data-value={ value }
				disabled={ disabled }
				onClick={ () => ( open ? close() : show() ) }
				onKeyDown={ ( event ) => {
					if (
						! open &&
						( event.key === 'ArrowDown' || event.key === 'ArrowUp' )
					) {
						event.preventDefault();
						show();
					}
				} }
			>
				{ chosen?.badge && (
					<span className="bp-cb-searchselect__badge">
						{ chosen.badge }
					</span>
				) }
				<span
					className="bp-cb-searchselect__value"
					title={ chosen?.label }
				>
					{ chosen?.label ?? value }
				</span>
				<svg
					className="bp-cb-searchselect__chevron"
					width="12"
					height="12"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="2.5"
					strokeLinecap="round"
					strokeLinejoin="round"
					aria-hidden="true"
				>
					<polyline points="6 9 12 15 18 9" />
				</svg>
			</button>

			{ open && (
				<div className="bp-cb-searchselect__panel">
					<input
						ref={ search }
						type="text"
						className="bp-cb-searchselect__search"
						role="combobox"
						aria-expanded="true"
						aria-controls={ listId }
						aria-autocomplete="list"
						aria-activedescendant={
							shown[ active ] ? optionId( active ) : undefined
						}
						aria-label={ searchLabel }
						placeholder={ searchLabel }
						autoComplete="off"
						spellCheck={ false }
						value={ query }
						onChange={ ( event ) => {
							setQuery( event.target.value );
							setActive( 0 );
						} }
						onKeyDown={ onSearchKey }
					/>
					<ul
						ref={ list }
						id={ listId }
						className="bp-cb-searchselect__list"
						role="listbox"
					>
						{ shown.map( ( option, index ) => (
							// The search field holds the keyboard; the mouse chooses here.
							// eslint-disable-next-line jsx-a11y/click-events-have-key-events
							<li
								key={ option.value }
								id={ optionId( index ) }
								role="option"
								aria-selected={ option.value === value }
								className={ `bp-cb-searchselect__option${
									index === active ? ' is-active' : ''
								}${
									option.value === value ? ' is-selected' : ''
								}` }
								data-value={ option.value }
								onMouseEnter={ () => setActive( index ) }
								onClick={ () => choose( option ) }
							>
								{ option.badge && (
									<span className="bp-cb-searchselect__badge">
										{ option.badge }
									</span>
								) }
								<span className="bp-cb-searchselect__label">
									{ option.label }
								</span>
							</li>
						) ) }
					</ul>
					{ shown.length === 0 && (
						<p className="bp-cb-searchselect__empty" role="status">
							{ emptyText }
						</p>
					) }
				</div>
			) }
		</div>
	);
}
