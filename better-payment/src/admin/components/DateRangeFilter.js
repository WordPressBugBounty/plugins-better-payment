import {
	useRef,
	useEffect,
	useLayoutEffect,
	useMemo,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { DateRangePicker, createStaticRanges } from 'react-date-range';
import {
	allTimeStart as allTimeStartDate,
	dateRangeLabel,
	filterFromSelection,
	isAllTimeSelection,
	selectionFromFilter,
} from './../utils/dateRange';
import {
	horizontalPopupOffset,
	contentBounds,
	revealPopup,
} from './../utils/popupPosition';
import { calendarNavigatorRenderer } from './CalendarNavigator';
import {
	resetRangeFocus,
	showCalendarMonth,
	shownCalendarMonth,
} from './../utils/calendarNavigator';
import { nameControls } from './../utils/calendarLabels';
import {
	createTypedNote,
	leftTheFilter,
	useTypedDateWarning,
} from './../utils/calendarTypedDates';
import {
	calendarFloor,
	clampToCalendar,
	daysUpToToday,
	typedStartRange,
	presetRanges,
	siteCalendarLocale,
	siteToday,
	typedDateExample,
	typedEndRange,
} from './../utils/calendarSettings';
import 'react-date-range/dist/styles.css';
import 'react-date-range/dist/theme/default.css';

/**
 * DateRangeFilter Component
 *
 * The Transactions and Subscriptions lists' date filter (2.5.1: the look of Pro's Analytics date
 * range — brand-colour selection, divided presets, typed dates, Reset + Apply — plus **All Time**).
 * A list with no date filter shows every row, so All Time is the empty filter ('' / ''), which is
 * also what the trigger shows by default. The calendar shows it, like Analytics, as the list's
 * span: its oldest day (`allTimeStart`) to today, selected, both dates in the inputs.
 *
 * No day after today can be picked, typed or reached through a preset: a list holds what has
 * already happened. The week starts on the site's day and months carry the site's names
 * (utils/calendarSettings.js). Escape closes the popup; closing it without Apply drops what was
 * picked.
 *
 * @param {string} dateFrom - Start date (YYYY-MM-DD format)
 * @param {string} dateTo - End date (YYYY-MM-DD format)
 * @param {function} onChange - Callback when Apply button is clicked
 * @param {boolean} isOpen - Whether the dropdown is currently open
 * @param {function} onToggle - Callback to toggle dropdown open/closed
 * @param {function} onClose - Callback to close the dropdown
 * @param {string} allTimeStart - The list's oldest day (`YYYY-MM-DD`, its count route's
 *                                `first_date`): where All Time starts; '' = today.
 */
const DateRangeFilter = ( {
	dateFrom,
	dateTo,
	onChange,
	isOpen,
	onToggle,
	onClose,
	allTimeStart = '',
} ) => {
	const dropdownRef = useRef( null );
	const popupRef = useRef( null );
	const pickerRef = useRef( null );
	const triggerRef = useRef( null );
	// See clampToToday(): a new value for each typed date that is cut.
	const clampCount = useRef( 0 );
	// Which typed-date box a change is being applied from, if any. The
	// library applies a typed date on Enter and on blur, in that same event:
	// the popup hears it first (capture), so handleDateChange() knows. When
	// Tab only passed through the boxes, the next day picked is the range's
	// start, not the end of the box the focus passed last.
	const typedNote = useRef( null );
	if ( ! typedNote.current ) {
		typedNote.current = createTypedNote( {
			onLeftByTab: () => resetRangeFocus( pickerRef.current ),
		} );
	}
	// The month to show again after a click on a day.
	const keepMonth = useRef( null );
	// A typed date that could not be read.
	const [ unreadDate, clearUnreadDate ] = useTypedDateWarning(
		popupRef,
		isOpen
	);
	const allTimeLabel = __( 'All Time', 'better-payment' );

	// The site's week start and month / day names.
	const locale = siteCalendarLocale();
	const weekStartsOn = locale.options?.weekStartsOn ?? 0;

	// All Time's span: the list's oldest day to today (local midnight).
	// Today on the SITE's calendar: the list is filtered by the site's day.
	const today = siteToday();
	const todayKey = today.getTime();
	const allStart = allTimeStartDate( allTimeStart, today );
	// The calendar's first day: the oldest row's year, and never later than
	// last year. Nothing can be picked, typed or reached before it.
	const floor = calendarFloor( allStart, today );
	const floorKey = floor.getTime();

	// Reset changes it, to close a month or year grid left open.
	const [ closeSignal, setCloseSignal ] = useState( 0 );
	const renderCalendarNavigator = useMemo(
		() => calendarNavigatorRenderer( { closeSignal, today } ),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[ closeSignal, todayKey ]
	);

	// Names for a screen reader. The library takes the two typed-date boxes'
	// (and their placeholders, "Early" and "Continuous" by default); the
	// presets and the "days" box it has no prop for (utils/calendarLabels.js).
	const ariaLabels = useMemo(
		() => ( {
			dateInput: {
				selection: {
					startDate: __( 'Start date', 'better-payment' ),
					endDate: __( 'End date', 'better-payment' ),
				},
			},
		} ),
		[]
	);
	useLayoutEffect( () => {
		nameControls( popupRef.current, {
			daysLabel: __( 'Number of days up to today', 'better-payment' ),
		} );
	} );

	// Both ends are parsed from LOCAL calendar parts (selectionFromFilter), never
	// `new Date('Y-m-d')`, which is UTC midnight and opens the calendar on the
	// previous day west of Greenwich.
	const selectionFrom = ( from, to ) =>
		selectionFromFilter( from, to, allStart, today );

	const [ state, setState ] = useState( [
		selectionFrom( dateFrom, dateTo ),
	] );

	// The presets, worked out from today (the library's own are worked out
	// once, when the script loads, and two of them end on a day still to
	// come), plus All Time, which clears the filter and shows the list's whole
	// span on the calendar.
	const presetLabels = {
		today: __( 'Today', 'better-payment' ),
		yesterday: __( 'Yesterday', 'better-payment' ),
		thisWeek: __( 'This Week', 'better-payment' ),
		lastWeek: __( 'Last Week', 'better-payment' ),
		thisMonth: __( 'This Month', 'better-payment' ),
		lastMonth: __( 'Last Month', 'better-payment' ),
	};
	const staticRanges = useMemo(
		() =>
			createStaticRanges( [
				...presetRanges( today, weekStartsOn ).map(
					( { key, startDate, endDate } ) => ( {
						label: presetLabels[ key ],
						// `preset` tells handleDateChange() this is no
						// click on a day.
						range: () => ( { startDate, endDate, preset: key } ),
					} )
				),
				{
					label: allTimeLabel,
					range: () => ( {
						startDate: allStart,
						endDate: today,
						allTime: true,
						preset: 'allTime',
					} ),
					isSelected: ( range ) =>
						isAllTimeSelection( range, allStart, today ),
				},
			] ),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[ todayKey, weekStartsOn, allStart.getTime() ]
	);

	// "days up to today" only: "days starting today" picked days to come.
	const inputRanges = useMemo(
		() => [
			{
				label: __( 'days up to today', 'better-payment' ),
				getCurrentValue: daysUpToToday( today ).getCurrentValue,
				range: ( value ) => ( {
					...daysUpToToday( today ).range( value ),
					preset: 'days',
				} ),
			},
		],
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[ todayKey ]
	);

	// The calendar follows the filter it displays (and All Time's start once the
	// list's oldest day arrives). Without this the picker keeps its last selection
	// after the list's Reset button clears the range, so reopening it shows a
	// range that is no longer applied.
	useEffect( () => {
		setState( [ selectionFrom( dateFrom, dateTo ) ] );
	}, [ dateFrom, dateTo, allTimeStart ] );

	// A popup closed without Apply (a click outside, Escape, the trigger) drops
	// what was picked: reopened, it showed a range the list was not filtered
	// by, under a trigger that named another.
	useEffect( () => {
		if ( ! isOpen ) {
			setState( [ selectionFrom( dateFrom, dateTo ) ] );
		}
	}, [ isOpen ] );

	// Escape closes the popup and hands the focus back to its trigger. An open
	// month or year grid takes the key first (CalendarNavigator stops it).
	useEffect( () => {
		if ( ! isOpen ) {
			return undefined;
		}
		const onKeyDown = ( event ) => {
			if ( event.key === 'Escape' ) {
				onClose();
				triggerRef.current?.focus();
			}
		};
		document.addEventListener( 'keydown', onKeyDown );
		return () => document.removeEventListener( 'keydown', onKeyDown );
	}, [ isOpen, onClose ] );

	// All Time is shown on THIS month, where a new pick usually starts. The
	// library moves its calendar to the selection's start whenever the selection
	// changes, and All Time starts at the list's oldest row: choosing it, or the
	// oldest day arriving after the popup opened, threw the calendar years back.
	// A layout effect, so the jump is never painted.
	useLayoutEffect( () => {
		const month = keepMonth.current;
		keepMonth.current = null;
		if ( isOpen && state[ 0 ]?.allTime ) {
			showCalendarMonth( pickerRef.current, today );
		} else if ( isOpen && month ) {
			// A click on a day: the month it was clicked in stays. The
			// library goes back to the selection's start, which undid the
			// navigation of anyone picking a range across two months.
			showCalendarMonth( pickerRef.current, month );
		}
	}, [ state, isOpen ] );

	// Where the popup sits, measured once it is open: right-aligned to the
	// trigger when that fits, otherwise moved right so it never slides under the
	// wp-admin menu (see horizontalPopupOffset). `null` = not measured yet.
	const [ popupLeft, setPopupLeft ] = useState( null );

	useLayoutEffect( () => {
		if ( ! isOpen ) {
			setPopupLeft( null );
			return;
		}
		const place = () => {
			const trigger = dropdownRef.current;
			const popup = popupRef.current;
			if ( ! trigger || ! popup ) {
				return;
			}
			const rect = trigger.getBoundingClientRect();
			setPopupLeft(
				horizontalPopupOffset( {
					triggerLeft: rect.left,
					triggerRight: rect.right,
					popupWidth: popup.offsetWidth,
					...contentBounds(),
				} )
			);
		};
		place();
		window.addEventListener( 'resize', place );
		return () => window.removeEventListener( 'resize', place );
	}, [ isOpen ] );

	// An opened popup takes the focus (Tab then starts at its first preset,
	// not somewhere after the trigger) and is brought onto the screen: on a
	// phone it hangs below the toolbar and its Apply was under the fold.
	useEffect( () => {
		if ( isOpen && popupLeft !== null ) {
			popupRef.current?.focus( { preventScroll: true } );
			revealPopup( popupRef.current );
		}
	}, [ isOpen, popupLeft !== null ] );

	// Handle click outside to close dropdown
	useEffect( () => {
		const handleClickOutside = ( event ) => {
			if (
				dropdownRef.current &&
				! dropdownRef.current.contains( event.target )
			) {
				onClose();
			}
		};

		if ( isOpen ) {
			document.addEventListener( 'mousedown', handleClickOutside );
			return () =>
				document.removeEventListener( 'mousedown', handleClickOutside );
		}
	}, [ isOpen, onClose ] );

	const handleDateChange = ( item ) => {
		// A picked range keeps the previous one's fields: All Time holds only while
		// the dates are still its span.
		// Neither end past today or before the calendar's first day: `minDate`
		// and `maxDate` stop a click, not a typed date or the "days" box.
		clampCount.current = ( clampCount.current % 900 ) + 1;
		const typed = typedNote.current.take();
		const clamped = clampToCalendar(
			item.selection,
			floor,
			today,
			clampCount.current
		);
		// A typed start keeps the end that was there (the library drops it),
		// and a typed end keeps the start.
		let picked = clamped;
		if ( typed === 0 ) {
			picked = typedStartRange( state[ 0 ], clamped, clampCount.current );
		} else if ( typed === 1 ) {
			picked = typedEndRange( state[ 0 ], clamped, clampCount.current );
		}
		const { startDate, endDate } = picked;
		// Neither a preset nor a typed date: a click on a day.
		if ( ! item.selection?.preset && typed < 0 ) {
			keepMonth.current = shownCalendarMonth( pickerRef.current );
		}
		clearUnreadDate();
		setState( [
			{
				startDate,
				endDate,
				key: 'selection',
				allTime: isAllTimeSelection(
					{ ...item.selection, startDate, endDate },
					allStart,
					today
				),
			},
		] );
	};

	const handleApply = () => {
		// Local calendar parts (toIsoDate), NOT toISOString(): that converts to
		// UTC first, so a user in UTC+6 picking 16 Aug sent 15 Aug to the server
		// and the list came back for the wrong day. All Time sends '' / ''.
		const filter = filterFromSelection( state[ 0 ] );
		onChange( filter.dateFrom, filter.dateTo );
		onClose();
	};

	// Reset: back to All Time, the lists' default. The popup stays open and
	// shows it (it used to close, as if Reset were a way out of the popup).
	const handleReset = () => {
		onChange( '', '' );
		// The filter may already be All Time, and then nothing above runs.
		setState( [ selectionFrom( '', '' ) ] );
		showCalendarMonth( pickerRef.current, today );
		// A month or year grid left open goes back to the days.
		setCloseSignal( ( signal ) => signal + 1 );
	};

	// Tab past Apply (or Shift+Tab past the trigger) took the focus out of
	// the filter and left the popup open over whatever had the focus next.
	// Only a focus that went somewhere: a click outside is the mousedown
	// handler's, and a window that lost the focus closes nothing.
	const closeWhenFocusLeaves = ( event ) => {
		if (
			isOpen &&
			leftTheFilter( dropdownRef.current, event.relatedTarget )
		) {
			onClose();
		}
	};

	const displayLabel = dateRangeLabel(
		dateFrom,
		dateTo,
		allTimeLabel,
		locale
	);

	// Check if filter has non-default values
	const hasValue = displayLabel !== allTimeLabel;
	const isActive = isOpen || hasValue;

	return (
		<div
			ref={ dropdownRef }
			className={ `bp-flex align-items_center gap-8 bp-transactions_list-form-select bp-date-range-filter${
				isActive ? ' active' : ''
			}` }
			style={ { position: 'relative' } }
			onClick={ onToggle }
			onBlur={ closeWhenFocusLeaves }
		>
			<button
				ref={ triggerRef }
				className="bp-flex align-items_center gap-8 bp-filter-dropdown-trigger"
				type="button"
				aria-haspopup="dialog"
				aria-expanded={ isOpen }
			>
				<span className="bp-font_ibm select-name">
					{ displayLabel }
				</span>
				<span className="line-height_0">
					<svg
						width="11"
						height="6"
						viewBox="0 0 11 6"
						fill="none"
						xmlns="http://www.w3.org/2000/svg"
						className={ isOpen ? 'bp-dropdown-icon-open' : '' }
					>
						<path
							d="M0.75 0.75L5.25 5.25L9.75 0.75"
							stroke="#8F9AB0"
							strokeWidth="1.5"
							strokeLinecap="round"
							strokeLinejoin="round"
						/>
					</svg>
				</span>
			</button>

			{ isOpen && (
				<div
					ref={ popupRef }
					className={ `bp-date-range-dropdown${
						state[ 0 ]?.allTime ? ' is-all-time' : ''
					}${ unreadDate ? ' has-unread-date' : '' }` }
					onKeyDownCapture={ typedNote.current.note }
					onBlurCapture={ typedNote.current.note }
					onMouseDownCapture={ typedNote.current.forget }
					style={
						popupLeft === null
							? { right: 0 }
							: { left: popupLeft, right: 'auto' }
					}
					role="dialog"
					aria-label={ __( 'Date range', 'better-payment' ) }
					tabIndex={ -1 }
					onClick={ ( e ) => e.stopPropagation() }
				>
					<DateRangePicker
						ref={ pickerRef }
						onChange={ handleDateChange }
						ranges={ state }
						staticRanges={ staticRanges }
						inputRanges={ inputRanges }
						// Nothing after today: a list holds what has happened.
						maxDate={ today }
						// Nothing before the oldest row's year either.
						minDate={ floor }
						// The site's week start and month / day names.
						locale={ locale }
						weekStartsOn={ weekStartsOn }
						months={ 1 }
						direction="horizontal"
						moveRangeOnFirstSelection={ false }
						showSelectionPreview={ false }
						editableDateInputs={ true }
						rangeColors={ [ '#6B59EE' ] }
						ariaLabels={ ariaLabels }
						startDatePlaceholder={ __(
							'Start date',
							'better-payment'
						) }
						endDatePlaceholder={ __(
							'End date',
							'better-payment'
						) }
						// The hover and focus preview: the library's is blue.
						color="#6B59EE"
						// The month and year: a title over a month grid, in
						// place of the library's two native selects.
						navigatorRenderer={ renderCalendarNavigator }
						// All Time spans years: open on this month, not on the
						// oldest row's. Read at mount only; the effect above
						// holds it afterwards.
						shownDate={ state[ 0 ]?.allTime ? today : undefined }
					/>
					<div className="bp-date-range-dropdown_footer">
						<button
							type="button"
							onClick={ handleReset }
							className="bp-font_ibm fx-4 bp-date-range-dropdown_reset"
						>
							{ __( 'Reset', 'better-payment' ) }
						</button>
						{ /* What a typed date has to look like, while one cannot
						be read. Between the two buttons, and empty the rest of
						the time: shown above them it pushed them down as the
						box was left, out from under a click on Apply. */ }
						<p className="bp-date-range-hint" aria-live="polite">
							{ unreadDate
								? sprintf(
										/* translators: %s: a date, like "Nov 5, 2026". */
										__(
											'Type a date like %s.',
											'better-payment'
										),
										typedDateExample( today, locale )
								  )
								: '' }
						</p>
						<button
							type="button"
							onClick={ handleApply }
							className="bp-font_ibm fx-4 bp-date-range-dropdown_apply"
						>
							{ __( 'Apply', 'better-payment' ) }
						</button>
					</div>
				</div>
			) }
		</div>
	);
};

export default DateRangeFilter;
