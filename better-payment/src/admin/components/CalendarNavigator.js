import {
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { flushSync } from 'react-dom';
import { __ } from '@wordpress/i18n';
import {
	canStep,
	clampDay,
	dayInRange,
	gridMove,
	moveDay,
	monthCells,
	yearCells,
	yearPageStart,
	CELLS,
} from './../utils/calendarNavigator';
import { longDateLabel, siteToday } from './../utils/calendarSettings';

const Chevron = ( { direction } ) => {
	const paths = {
		left: 'M7.5 2.5L4 6l3.5 3.5',
		right: 'M4.5 2.5L8 6 4.5 9.5',
		down: 'M2.5 4.5L6 8l3.5-3.5',
	};
	return (
		<svg
			width="12"
			height="12"
			viewBox="0 0 12 12"
			fill="none"
			aria-hidden="true"
			focusable="false"
		>
			<path
				d={ paths[ direction ] }
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
};

/**
 * The date-range calendar's header: previous / next and a title that opens a month grid, and
 * from there a year grid. It stands in for react-date-range's two native selects (the year one
 * listed 120 years and ran the height of the screen).
 *
 * One row in every view. On the calendar the arrows step a month and the title reads
 * "November 2026"; on the month grid they step a year and the title reads "2026"; on the year
 * grid they step twelve years and the title reads "2016 – 2027". Picking a year goes back to
 * the month grid, picking a month goes back to the calendar. Escape closes a grid.
 *
 * No `<span>` in here on purpose: both popups that hold the calendar restyle every span.
 *
 * It also looks after the DAYS under it, which are the library's own buttons and so cannot be
 * given props. The library makes every day a tab stop (thirty presses of Tab to get past a
 * month), names a day by its number alone ("1"), and gives the arrow keys nothing to do. After
 * each render the header names every day in full, leaves ONE day in the tab order, and a key
 * listener on the month moves the focus with the arrows, Home / End and Page Up / Page Down
 * (`moveDay()`), into the next or previous month when it has to; a Page Up / Page Down
 * that would overshoot the calendar stops at its first or last day (`clampDay()`).
 *
 * @param {Object}   props
 * @param {Date}     props.focusedDate     The month the calendar shows.
 * @param {Function} props.changeShownDate react-date-range's own mover.
 * @param {Date}     props.minDate         The calendar's first day.
 * @param {Date}     props.maxDate         The calendar's last day.
 * @param {Object}   props.locale          The calendar's date-fns locale (month names).
 * @param {number}   props.closeSignal     A number the popup changes to close an open grid
 *                                         (its Reset): the calendar may not move then.
 * @param {Date}     props.today           Today on the site's calendar (the popup's own); worked
 *                                         out here when omitted.
 */
const CalendarNavigator = ( {
	focusedDate,
	changeShownDate,
	minDate,
	maxDate,
	locale,
	closeSignal = 0,
	today: givenToday,
} ) => {
	// null = the calendar; 'months' / 'years' = a grid in its place.
	const [ view, setView ] = useState( null );
	const [ year, setYear ] = useState( focusedDate.getFullYear() );
	const [ pageStart, setPageStart ] = useState( yearPageStart( year ) );
	const navRef = useRef( null );
	const titleRef = useRef( null );
	const gridRef = useRef( null );
	// A day to focus once the calendar shows its month (an arrow key that left
	// the month).
	const pendingDay = useRef( null );
	// Focus goes back to the title only after a grid closed by the keyboard or a pick.
	const refocusTitle = useRef( false );

	const shownYear = focusedDate.getFullYear();
	const shownMonth = focusedDate.getMonth();

	// The calendar moved (a pick here, a preset, a typed date): back to it.
	useEffect( () => {
		setView( null );
		setYear( shownYear );
	}, [ shownYear, shownMonth ] );

	// The popup's Reset: back to the calendar, even when it did not move.
	const seenSignal = useRef( closeSignal );
	useEffect( () => {
		if ( seenSignal.current !== closeSignal ) {
			seenSignal.current = closeSignal;
			setView( null );
			setYear( shownYear );
		}
	}, [ closeSignal ] );

	// Escape closes an open grid from anywhere, not only from inside it (the
	// focus may be on a typed date or on Reset). Heard on the document in the
	// capture phase and stopped there, so the popup's own Escape, which closes
	// the popup, does not hear the same key.
	useEffect( () => {
		if ( ! view ) {
			return undefined;
		}
		const onKeyDown = ( event ) => {
			if ( event.key !== 'Escape' ) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			refocusTitle.current = true;
			setView( null );
			setYear( shownYear );
		};
		document.addEventListener( 'keydown', onKeyDown, true );
		return () => document.removeEventListener( 'keydown', onKeyDown, true );
	}, [ view, shownYear ] );

	// A grid that opens takes the focus on its chosen cell; a closed one hands it back.
	useEffect( () => {
		if ( view ) {
			const cells = gridRef.current?.querySelectorAll( 'button' ) ?? [];
			const target =
				gridRef.current?.querySelector(
					'.is-current:not(:disabled)'
				) ?? Array.from( cells ).find( ( cell ) => ! cell.disabled );
			target?.focus();
		} else if ( refocusTitle.current ) {
			refocusTitle.current = false;
			titleRef.current?.focus();
		}
		// Only when the view changes: stepping a year with an arrow keeps the
		// focus on the arrow.
	}, [ view ] );

	const weekStartsOn = locale?.options?.weekStartsOn ?? 0;

	/** The library's month element, a sibling of this header. */
	const monthsNode = () =>
		navRef.current?.parentElement?.querySelector( '.rdrMonths' ) ?? null;

	/** The shown month's own day buttons, in order: day 1 first. */
	const ownDays = ( months ) =>
		Array.from(
			months?.querySelectorAll( '.rdrDay:not(.rdrDayPassive)' ) ?? []
		);

	// After every render (the library draws the days again on each pick and
	// each hover): name the days, and leave one of them in the tab order. A
	// layout effect: it runs inside the flushSync() below, so the day is
	// focused before the next key arrives.
	useLayoutEffect( () => {
		const months = monthsNode();
		if ( ! months ) {
			return;
		}
		months
			.querySelectorAll( '.rdrDay.rdrDayPassive' )
			.forEach( ( day ) => day.setAttribute( 'aria-hidden', 'true' ) );

		const days = ownDays( months );
		const siteDay = givenToday ?? siteToday();
		const isSiteToday = ( number ) =>
			siteDay.getFullYear() === shownYear &&
			siteDay.getMonth() === shownMonth &&
			siteDay.getDate() === number;
		const isPicked = ( day ) =>
			!! day.querySelector(
				'.rdrStartEdge, .rdrEndEdge, .rdrInRange, .rdrSelected'
			);
		const canFocus = ( day ) =>
			! day.classList.contains( 'rdrDayDisabled' );

		days.forEach( ( day, index ) => {
			const date = new Date( shownYear, shownMonth, index + 1 );
			day.dataset.day = String( index + 1 );
			day.removeAttribute( 'aria-hidden' );
			day.setAttribute( 'aria-label', longDateLabel( date, locale ) );
			day.setAttribute( 'aria-pressed', String( isPicked( day ) ) );
			// Today is the SITE's day. The library marks the browser's
			// (`.rdrDayToday`), a day off for an administrator in another
			// timezone: the mark is this attribute, and the popup's styles
			// draw today's underline from it.
			if ( isSiteToday( index + 1 ) ) {
				day.setAttribute( 'aria-current', 'date' );
			} else {
				day.removeAttribute( 'aria-current' );
			}
		} );

		const wanted =
			pendingDay.current &&
			pendingDay.current.getFullYear() === shownYear &&
			pendingDay.current.getMonth() === shownMonth
				? days[ pendingDay.current.getDate() - 1 ]
				: null;
		const anchor =
			( wanted && canFocus( wanted ) ? wanted : null ) ??
			days.find( ( day ) => day === document.activeElement ) ??
			days.find( ( day ) => canFocus( day ) && isPicked( day ) ) ??
			days.find(
				( day ) =>
					canFocus( day ) &&
					day.getAttribute( 'aria-current' ) === 'date'
			) ??
			days.find( canFocus );

		days.forEach( ( day ) => {
			if ( canFocus( day ) ) {
				day.tabIndex = day === anchor ? 0 : -1;
			}
		} );

		if ( wanted ) {
			pendingDay.current = null;
			anchor?.focus();
		}
	} );

	// The arrow keys among the days. The listener reads the newest values
	// through a ref: it is attached once, to an element the library owns.
	const dayKeys = useRef( null );
	dayKeys.current = {
		shownYear,
		shownMonth,
		weekStartsOn,
		minDate,
		maxDate,
		changeShownDate,
	};
	useEffect( () => {
		const months = monthsNode();
		if ( ! months ) {
			return undefined;
		}
		const onKeyDown = ( event ) => {
			const day = event.target?.closest?.( '.rdrDay' );
			const number = Number( day?.dataset?.day );
			if ( ! number || event.altKey || event.ctrlKey || event.metaKey ) {
				return;
			}
			const now = dayKeys.current;
			const from = new Date( now.shownYear, now.shownMonth, number );
			const moved = moveDay( from, event.key, now.weekStartsOn );
			if ( ! moved ) {
				return;
			}
			event.preventDefault();
			// A month's step that overshoots the calendar stops at its first
			// or last day; any other key that would leave it does nothing.
			const next =
				event.key === 'PageUp' || event.key === 'PageDown'
					? clampDay( moved, now.minDate, now.maxDate )
					: moved;
			if (
				! dayInRange( next, now.minDate, now.maxDate ) ||
				( next.getFullYear() === from.getFullYear() &&
					next.getMonth() === from.getMonth() &&
					next.getDate() === from.getDate() )
			) {
				return;
			}
			if (
				next.getFullYear() === now.shownYear &&
				next.getMonth() === now.shownMonth
			) {
				const target = ownDays( months )[ next.getDate() - 1 ];
				if ( target ) {
					ownDays( months ).forEach( ( other ) => {
						if ( ! other.classList.contains( 'rdrDayDisabled' ) ) {
							other.tabIndex = other === target ? 0 : -1;
						}
					} );
					target.focus();
				}
				return;
			}
			// Another month: show it, then focus the day (the effect above).
			// Rendered at once: this is a native listener, where React would
			// otherwise wait, and a second key pressed meanwhile would be
			// worked out from the month that was on screen before.
			pendingDay.current = next;
			flushSync( () =>
				now.changeShownDate(
					new Date( next.getFullYear(), next.getMonth(), 1 ),
					'set'
				)
			);
		};
		months.addEventListener( 'keydown', onKeyDown );
		return () => months.removeEventListener( 'keydown', onKeyDown );
	}, [] );

	const monthName = ( month, width = 'wide' ) =>
		locale?.localize?.month( month, { width } ) ?? String( month + 1 );

	const handleTitle = () => {
		if ( view === 'months' ) {
			setPageStart( yearPageStart( year ) );
			setView( 'years' );
		} else {
			// From the calendar, and back from the year grid.
			setView( 'months' );
		}
	};

	const step = ( direction ) => {
		if ( view === 'years' ) {
			setPageStart( pageStart + direction * CELLS );
		} else if ( view === 'months' ) {
			setYear( year + direction );
		} else {
			changeShownDate( direction, 'monthOffset' );
		}
	};

	const pickMonth = ( month ) => {
		refocusTitle.current = true;
		if ( year === shownYear && month === shownMonth ) {
			// Nothing moves, so the effect above does not run.
			setView( null );
			return;
		}
		changeShownDate( new Date( year, month, 1 ), 'set' );
	};

	const pickYear = ( value ) => {
		setYear( value );
		setView( 'months' );
	};

	const handleGridKeyDown = ( event ) => {
		const cells = Array.from(
			gridRef.current?.querySelectorAll( 'button' ) ?? []
		);
		const next = gridMove(
			cells.indexOf( event.target ),
			event.key,
			cells.length
		);
		if ( next === null || cells.indexOf( event.target ) < 0 ) {
			return;
		}
		event.preventDefault();
		if ( ! cells[ next ].disabled ) {
			cells[ next ].focus();
		}
	};

	const today = givenToday ?? siteToday();
	const allowed = canStep( {
		view,
		shown: focusedDate,
		year,
		pageStart,
		minDate,
		maxDate,
	} );

	const labels = {
		null: {
			title: `${ monthName( shownMonth ) } ${ shownYear }`,
			titleHint: __( 'Choose a month and year', 'better-payment' ),
			previous: __( 'Previous month', 'better-payment' ),
			next: __( 'Next month', 'better-payment' ),
		},
		months: {
			title: String( year ),
			titleHint: __( 'Choose a year', 'better-payment' ),
			previous: __( 'Previous year', 'better-payment' ),
			next: __( 'Next year', 'better-payment' ),
		},
		years: {
			title: `${ pageStart } – ${ pageStart + CELLS - 1 }`,
			titleHint: __( 'Back to the months', 'better-payment' ),
			previous: __( 'Previous years', 'better-payment' ),
			next: __( 'Next years', 'better-payment' ),
		},
	}[ String( view ) ];

	const cells =
		view === 'years'
			? yearCells( pageStart, year, today, minDate, maxDate ).map(
					( cell ) => ( {
						...cell,
						label: String( cell.value ),
						name: String( cell.value ),
						pick: () => pickYear( cell.value ),
					} )
			  )
			: monthCells( year, focusedDate, today, minDate, maxDate ).map(
					( cell ) => ( {
						...cell,
						label: monthName( cell.value, 'abbreviated' ),
						name: `${ monthName( cell.value ) } ${ year }`,
						pick: () => pickMonth( cell.value ),
					} )
			  );

	const gridAnchor = (
		cells.find( ( cell ) => cell.current && ! cell.disabled ) ??
		cells.find( ( cell ) => ! cell.disabled )
	)?.value;

	return (
		<>
			<div
				ref={ navRef }
				className={ `bp-cal-nav${ view ? ' is-open' : '' }` }
				data-view={ view ?? 'days' }
			>
				<button
					type="button"
					className="bp-cal-nav__arrow bp-cal-nav__arrow--previous"
					aria-label={ labels.previous }
					disabled={ ! allowed.previous }
					onClick={ () => step( -1 ) }
				>
					<Chevron direction="left" />
				</button>
				<button
					type="button"
					ref={ titleRef }
					className="bp-cal-nav__title"
					aria-expanded={ view !== null }
					title={ labels.titleHint }
					onClick={ handleTitle }
				>
					{ labels.title }
					{ view !== 'years' && <Chevron direction="down" /> }
				</button>
				<button
					type="button"
					className="bp-cal-nav__arrow bp-cal-nav__arrow--next"
					aria-label={ labels.next }
					disabled={ ! allowed.next }
					onClick={ () => step( 1 ) }
				>
					<Chevron direction="right" />
				</button>
			</div>
			{ view && (
				// eslint-disable-next-line jsx-a11y/no-static-element-interactions
				<div
					ref={ gridRef }
					className={ `bp-cal-grid bp-cal-grid--${ view }` }
					role="group"
					aria-label={
						view === 'years'
							? __( 'Choose a year', 'better-payment' )
							: __( 'Choose a month', 'better-payment' )
					}
					onKeyDown={ handleGridKeyDown }
				>
					{ cells.map( ( cell ) => (
						<button
							key={ cell.value }
							type="button"
							className={ `bp-cal-grid__cell${
								cell.current ? ' is-current' : ''
							}${ cell.today ? ' is-today' : '' }` }
							data-value={ cell.value }
							aria-label={ cell.name }
							aria-pressed={ cell.current }
							// One tab stop for the grid; the arrow keys move
							// inside it.
							tabIndex={ cell.value === gridAnchor ? 0 : -1 }
							disabled={ cell.disabled }
							onClick={ cell.pick }
						>
							{ cell.label }
						</button>
					) ) }
				</div>
			) }
		</>
	);
};

/**
 * Build react-date-range's `navigatorRenderer`.
 *
 * @param {Object} [options]
 * @param {number} [options.closeSignal] Change it to close an open grid.
 * @param {Date}   [options.today]       Today on the site's calendar.
 * @return {Function} `( focusedDate, changeShownDate, props ) => element`.
 */
export const calendarNavigatorRenderer =
	( { closeSignal = 0, today } = {} ) =>
	( focusedDate, changeShownDate, props ) => (
		<CalendarNavigator
			focusedDate={ focusedDate }
			changeShownDate={ changeShownDate }
			minDate={ props?.minDate }
			maxDate={ props?.maxDate }
			locale={ props?.locale }
			closeSignal={ closeSignal }
			today={ today }
		/>
	);

/** The renderer with nothing to signal. */
export const renderCalendarNavigator = calendarNavigatorRenderer();

export default CalendarNavigator;
