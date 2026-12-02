import {
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from '@wordpress/element';
import {
	nextOptionIndex,
	toOptions,
	typeaheadIndex,
} from '../../utils/selectMenu';
import { dropSide } from '../../../campaign-builder/utils/dropSide';

// How long typed letters count as one word.
const TYPEAHEAD_MS = 700;

/**
 * The Settings page's select: the campaign builder's currency dropdown without
 * the search box.
 *
 * The closed control is a button that names the choice. Open, it is a listbox:
 * the arrow keys, Home and End move the highlight, typing a letter jumps to the
 * option that starts with it, Enter or Space chooses, Escape and a click
 * outside close it. Focus is on the list while it is open
 * (`aria-activedescendant` names the highlight) and returns to the button when
 * it closes.
 *
 * The list opens under the button, or above it when only there is room in the
 * window (`dropSide()`).
 *
 * @param {Object}       props
 * @param {string}       props.id          Id of the button (a `<label htmlFor>` names it).
 * @param {Array|Object} props.options     `{ value, label, badge? }` items, or a `{ value: label }` map.
 * @param {string}       props.value       The chosen value.
 * @param {Function}     props.onChange    Called with the new value.
 * @param {string}       props.labelledBy  Id of the element that names the setting.
 * @param {string}       props.placeholder Shown while no option is chosen.
 * @param {boolean}      props.disabled    Not changeable.
 * @return {JSX.Element} The control.
 */
export default function SelectMenu( {
	id,
	options,
	value,
	onChange,
	labelledBy,
	placeholder = '',
	disabled = false,
} ) {
	const [ open, setOpen ] = useState( false );
	const [ active, setActive ] = useState( -1 );
	const [ above, setAbove ] = useState( false );
	const wrap = useRef( null );
	const trigger = useRef( null );
	const list = useRef( null );
	const typed = useRef( { text: '', at: 0 } );

	const items = toOptions( options );
	const current = String( value ?? '' );
	const chosen = items.find( ( option ) => option.value === current );
	const listId = `${ id }-list`;
	const valueId = `${ id }-value`;
	const optionId = ( index ) => `${ id }-option-${ index }`;

	const close = ( refocus = true ) => {
		setOpen( false );
		if ( refocus ) {
			trigger.current?.focus();
		}
	};
	const choose = ( option ) => {
		if ( option && option.value !== current ) {
			onChange( option.value );
		}
		close();
	};
	const show = () => {
		typed.current = { text: '', at: 0 };
		setActive(
			Math.max(
				0,
				items.findIndex( ( option ) => option.value === current )
			)
		);
		setOpen( true );
	};

	// Which side the list opens on, before paint, so it never jumps.
	useLayoutEffect( () => {
		if ( ! open ) {
			setAbove( false );
			return;
		}
		const panel = wrap.current?.querySelector( '.bp-select-menu__panel' );
		if ( ! panel || ! trigger.current ) {
			return;
		}
		const box = trigger.current.getBoundingClientRect();
		const place = dropSide( {
			below: window.innerHeight - box.bottom,
			above: box.top,
			height: panel.offsetHeight,
		} );
		setAbove( place.side === 'above' );
	}, [ open ] );

	// Opened: the list takes the keyboard.
	useEffect( () => {
		if ( ! open ) {
			return undefined;
		}
		list.current?.focus( { preventScroll: true } );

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
	}, [ active, open ] );

	const onListKey = ( event ) => {
		switch ( event.key ) {
			case 'ArrowDown':
			case 'ArrowUp':
			case 'Home':
			case 'End':
				event.preventDefault();
				setActive( nextOptionIndex( active, event.key, items.length ) );
				return;
			case 'Enter':
				event.preventDefault();
				choose( items[ active ] );
				return;
			case 'Escape':
				event.preventDefault();
				event.stopPropagation();
				close();
				return;
			case 'Tab':
				close( false );
				return;
			default:
		}

		// Space chooses, unless it is part of a word being typed.
		const now = Date.now();
		const typing = now - typed.current.at < TYPEAHEAD_MS;
		if ( event.key === ' ' && ! ( typing && typed.current.text ) ) {
			event.preventDefault();
			choose( items[ active ] );
			return;
		}
		if (
			event.key.length !== 1 ||
			event.ctrlKey ||
			event.metaKey ||
			event.altKey
		) {
			return;
		}

		event.preventDefault();
		const text = ( typing ? typed.current.text : '' ) + event.key;
		typed.current = { text, at: now };
		setActive( typeaheadIndex( items, text, active ) );
	};

	return (
		<div
			className={ `bp-select-menu${ open ? ' is-open' : '' }${
				above ? ' is-above' : ''
			}` }
			ref={ wrap }
		>
			<button
				ref={ trigger }
				id={ id }
				type="button"
				className="bp-select-menu__trigger bp-font_ibm"
				aria-haspopup="listbox"
				aria-expanded={ open }
				aria-controls={ open ? listId : undefined }
				aria-labelledby={
					labelledBy ? `${ labelledBy } ${ valueId }` : undefined
				}
				data-value={ current }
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
					<span className="bp-select-menu__badge">
						{ chosen.badge }
					</span>
				) }
				<span
					id={ valueId }
					className={ `bp-select-menu__value${
						chosen ? '' : ' is-placeholder'
					}` }
					title={ chosen?.label }
				>
					{ chosen?.label ?? ( current || placeholder ) }
				</span>
				<svg
					className="bp-select-menu__chevron"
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
				<div className="bp-select-menu__panel">
					<ul
						ref={ list }
						id={ listId }
						className="bp-select-menu__list bp-font_ibm"
						role="listbox"
						tabIndex={ -1 }
						aria-labelledby={ labelledBy }
						aria-activedescendant={
							items[ active ] ? optionId( active ) : undefined
						}
						onKeyDown={ onListKey }
					>
						{ items.map( ( option, index ) => (
							// The list holds the keyboard; the mouse chooses here.
							// eslint-disable-next-line jsx-a11y/click-events-have-key-events
							<li
								key={ option.value }
								id={ optionId( index ) }
								role="option"
								aria-selected={ option.value === current }
								className={ `bp-select-menu__option${
									index === active ? ' is-active' : ''
								}${
									option.value === current
										? ' is-selected'
										: ''
								}` }
								data-value={ option.value }
								onMouseEnter={ () => setActive( index ) }
								onClick={ () => choose( option ) }
							>
								{ option.badge && (
									<span className="bp-select-menu__badge">
										{ option.badge }
									</span>
								) }
								<span className="bp-select-menu__label">
									{ option.label }
								</span>
							</li>
						) ) }
					</ul>
				</div>
			) }
		</div>
	);
}
