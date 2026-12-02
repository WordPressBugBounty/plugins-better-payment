/**
 * The date-range calendar's month and year navigation (components/CalendarNavigator.js).
 *
 * react-date-range draws two native selects for the month and the year, and the year one lists
 * 120 years: opened, it ran the whole height of the screen. The navigator replaces them with a
 * title ("November 2026") that opens a grid of twelve months, and from there a grid of twelve
 * years. These are its rules, kept apart from the component so they can be tested without one.
 */

/** Years on one page of the year grid, and cells in the month grid. */
export const CELLS = 12;

/** Columns of both grids. */
export const COLUMNS = 3;

/**
 * The first year of the page of twelve that holds a year.
 *
 * Pages are fixed (…, 2016–2027, 2028–2039, …), so paging forward and back
 * always lands on the same twelve years.
 *
 * @param {number} year A year.
 * @return {number} The page's first year.
 */
export const yearPageStart = ( year ) => Math.floor( year / CELLS ) * CELLS;

/**
 * Whether any day of a month is inside the calendar's bounds.
 *
 * @param {number} year    Year.
 * @param {number} month   Month, 0 to 11.
 * @param {Date}   minDate The calendar's first day.
 * @param {Date}   maxDate The calendar's last day.
 * @return {boolean} True when the month can be shown.
 */
export const monthInRange = ( year, month, minDate, maxDate ) => {
	const index = year * 12 + month;
	const low = minDate
		? minDate.getFullYear() * 12 + minDate.getMonth()
		: -Infinity;
	const high = maxDate
		? maxDate.getFullYear() * 12 + maxDate.getMonth()
		: Infinity;
	return index >= low && index <= high;
};

/**
 * Whether a year is inside the calendar's bounds.
 *
 * @param {number} year    Year.
 * @param {Date}   minDate The calendar's first day.
 * @param {Date}   maxDate The calendar's last day.
 * @return {boolean} True when the year can be shown.
 */
export const yearInRange = ( year, minDate, maxDate ) =>
	year >= ( minDate ? minDate.getFullYear() : -Infinity ) &&
	year <= ( maxDate ? maxDate.getFullYear() : Infinity );

/**
 * The month grid of a year.
 *
 * @param {number} year    The year browsed.
 * @param {Date}   shown   The month the calendar shows.
 * @param {Date}   today   Today.
 * @param {Date}   minDate The calendar's first day.
 * @param {Date}   maxDate The calendar's last day.
 * @return {Array<{value: number, current: boolean, today: boolean, disabled: boolean}>} Twelve cells.
 */
export const monthCells = ( year, shown, today, minDate, maxDate ) =>
	Array.from( { length: CELLS }, ( _, month ) => ( {
		value: month,
		current: shown.getFullYear() === year && shown.getMonth() === month,
		today: today.getFullYear() === year && today.getMonth() === month,
		disabled: ! monthInRange( year, month, minDate, maxDate ),
	} ) );

/**
 * One page of the year grid.
 *
 * @param {number} pageStart The page's first year.
 * @param {number} chosen    The year the month grid is on.
 * @param {Date}   today     Today.
 * @param {Date}   minDate   The calendar's first day.
 * @param {Date}   maxDate   The calendar's last day.
 * @return {Array<{value: number, current: boolean, today: boolean, disabled: boolean}>} Twelve cells.
 */
export const yearCells = ( pageStart, chosen, today, minDate, maxDate ) =>
	Array.from( { length: CELLS }, ( _, offset ) => {
		const year = pageStart + offset;
		return {
			value: year,
			current: year === chosen,
			today: year === today.getFullYear(),
			disabled: ! yearInRange( year, minDate, maxDate ),
		};
	} );

/**
 * Whether the header's arrows can step, for the view that is open.
 *
 * Closed, an arrow steps one month; on the month grid, one year; on the year
 * grid, one page of years.
 *
 * @param {Object}      args
 * @param {string|null} args.view      null (calendar), 'months' or 'years'.
 * @param {Date}        args.shown     The month the calendar shows.
 * @param {number}      args.year      The year the month grid is on.
 * @param {number}      args.pageStart The year grid's first year.
 * @param {Date}        args.minDate   The calendar's first day.
 * @param {Date}        args.maxDate   The calendar's last day.
 * @return {{previous: boolean, next: boolean}} Which arrows work.
 */
export const canStep = ( {
	view,
	shown,
	year,
	pageStart,
	minDate,
	maxDate,
} ) => {
	if ( view === 'years' ) {
		return {
			previous: yearInRange( pageStart - 1, minDate, maxDate ),
			next: yearInRange( pageStart + CELLS, minDate, maxDate ),
		};
	}
	if ( view === 'months' ) {
		return {
			previous: yearInRange( year - 1, minDate, maxDate ),
			next: yearInRange( year + 1, minDate, maxDate ),
		};
	}
	const index = shown.getFullYear() * 12 + shown.getMonth();
	const at = ( i ) =>
		monthInRange( Math.floor( i / 12 ), i % 12, minDate, maxDate );
	return { previous: at( index - 1 ), next: at( index + 1 ) };
};

/**
 * Where an arrow key moves the focus inside a grid.
 *
 * @param {number} index   The focused cell.
 * @param {string} key     The key pressed.
 * @param {number} count   Cells in the grid.
 * @param {number} columns Columns in the grid.
 * @return {number|null} The cell to focus, null when the key is not a grid key
 *                       or would leave the grid.
 */
export const gridMove = ( index, key, count = CELLS, columns = COLUMNS ) => {
	const steps = {
		ArrowLeft: -1,
		ArrowRight: 1,
		ArrowUp: -columns,
		ArrowDown: columns,
	};
	if ( key === 'Home' ) {
		return 0;
	}
	if ( key === 'End' ) {
		return count - 1;
	}
	if ( ! ( key in steps ) ) {
		return null;
	}
	const next = index + steps[ key ];
	return next >= 0 && next < count ? next : null;
};

/**
 * Where a key moves the focus among the days of the calendar.
 *
 * The library makes every day a tab stop of its own (thirty presses of Tab to
 * get past a month) and gives the arrow keys nothing to do. The calendar keeps
 * ONE day in the tab order and these keys move from it: the arrows by a day or
 * a week, Home / End to the week's first / last day, Page Up / Page Down by a
 * month.
 *
 * @param {Date}   date         The focused day.
 * @param {string} key          The key pressed.
 * @param {number} weekStartsOn The week's first day, 0 (Sunday) to 6.
 * @return {Date|null} The day to focus, null when the key is not a day key.
 */
export const moveDay = ( date, key, weekStartsOn = 0 ) => {
	const at = ( days ) =>
		new Date( date.getFullYear(), date.getMonth(), date.getDate() + days );
	const sinceWeekStart = ( date.getDay() - weekStartsOn + 7 ) % 7;
	const byMonth = ( months ) => {
		const first = new Date(
			date.getFullYear(),
			date.getMonth() + months,
			1
		);
		const last = new Date(
			first.getFullYear(),
			first.getMonth() + 1,
			0
		).getDate();
		return new Date(
			first.getFullYear(),
			first.getMonth(),
			Math.min( date.getDate(), last )
		);
	};

	switch ( key ) {
		case 'ArrowLeft':
			return at( -1 );
		case 'ArrowRight':
			return at( 1 );
		case 'ArrowUp':
			return at( -7 );
		case 'ArrowDown':
			return at( 7 );
		case 'Home':
			return at( -sinceWeekStart );
		case 'End':
			return at( 6 - sinceWeekStart );
		case 'PageUp':
			return byMonth( -1 );
		case 'PageDown':
			return byMonth( 1 );
		default:
			return null;
	}
};

/**
 * A day held inside the calendar's bounds: the first or the last day when it
 * lies before or after them.
 *
 * Page Up and Page Down move a whole month. From 6 December, with today the 1st
 * of January, Page Down asks for 6 January, a day still to come: refused, and
 * the keyboard could not reach the current month at all that way. A month's
 * step that overshoots stops at the bound instead.
 *
 * @param {Date} date    A day.
 * @param {Date} minDate The calendar's first day.
 * @param {Date} maxDate The calendar's last day.
 * @return {Date} The day, or the bound it lies beyond (at local midnight).
 */
export const clampDay = ( date, minDate, maxDate ) => {
	const number = ( d ) =>
		d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate();
	const day = ( d ) => new Date( d.getFullYear(), d.getMonth(), d.getDate() );
	if ( maxDate && number( date ) > number( maxDate ) ) {
		return day( maxDate );
	}
	if ( minDate && number( date ) < number( minDate ) ) {
		return day( minDate );
	}
	return date;
};

/**
 * Whether a day is inside the calendar's bounds, by the calendar day (the
 * bounds may carry a time of day).
 *
 * @param {Date} date    A day.
 * @param {Date} minDate The calendar's first day.
 * @param {Date} maxDate The calendar's last day.
 * @return {boolean} True when the day can be picked.
 */
export const dayInRange = ( date, minDate, maxDate ) => {
	const number = ( d ) =>
		d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate();
	return (
		( ! minDate || number( date ) >= number( minDate ) ) &&
		( ! maxDate || number( date ) <= number( maxDate ) )
	);
};

/**
 * Show a month on a mounted react-date-range picker.
 *
 * The library moves its calendar to the START of the selection whenever the
 * selection changes, and reads `shownDate` only when it mounts. "All Time" starts
 * at the oldest row, so choosing it (or the oldest day arriving after the popup
 * opened) threw the calendar years back. The picker has no prop for "show this
 * month now"; its calendar's own `focusToDate()` is the one way in, reached
 * through the refs the library keeps. A library that drops them leaves the
 * calendar where it is.
 *
 * @param {Object|null} picker The DateRangePicker instance (a ref's `current`).
 * @param {Date}        date   A day of the month to show.
 * @return {boolean} Whether the calendar was asked to move.
 */
export const showCalendarMonth = ( picker, date ) => {
	const calendar = picker?.dateRange?.calendar;
	if ( typeof calendar?.focusToDate !== 'function' || ! date ) {
		return false;
	}
	calendar.focusToDate( date );
	return true;
};

/**
 * The month a mounted react-date-range picker shows.
 *
 * The library moves its calendar to the START of the selection after every
 * change. With one month on screen that undid the navigation of anyone picking
 * a range across two months: a click on the end day in November threw the
 * calendar back to October, the range's start. The popup reads the month before
 * a click on a day and shows it again afterwards (showCalendarMonth()).
 *
 * @param {Object|null} picker The DateRangePicker instance (a ref's `current`).
 * @return {Date|null} A day of the shown month, null when it cannot be read.
 */
export const shownCalendarMonth = ( picker ) => {
	const date = picker?.dateRange?.calendar?.state?.focusedDate;
	return date instanceof Date && ! isNaN( date.getTime() ) ? date : null;
};

/**
 * Make the next pick on a mounted react-date-range picker the range's START.
 *
 * The library remembers which end the next pick sets, and a typed-date box that
 * takes the focus arms its own end. That is right for a click on the end box
 * followed by a click on a day. It is wrong for someone going through the popup
 * with Tab: the focus passes the end box on its way to the days, and the first
 * day picked by keyboard then became the range's END, with the old start kept.
 * The popup calls this when Tab takes the focus out of the boxes and nothing
 * was typed. The picker has no prop that does it and still lets the library
 * move on to the end after a start is picked; this sets the library's own
 * state, on the picker and on its DateRange.
 *
 * @param {Object|null} picker The DateRangePicker instance (a ref's `current`).
 * @return {boolean} Whether the picker was reset.
 */
export const resetRangeFocus = ( picker ) => {
	const range = picker?.dateRange;
	if (
		typeof picker?.setState !== 'function' ||
		typeof range?.setState !== 'function'
	) {
		return false;
	}
	const index = range.state?.focusedRange?.[ 0 ] ?? 0;
	picker.setState( { focusedRange: [ index, 0 ] } );
	range.setState( { focusedRange: [ index, 0 ] } );
	return true;
};
