/**
 * What the date-range calendars share besides their header (utils/calendarNavigator.js): the
 * site's own week start and month / day names, the preset ranges, and the rule that no range
 * reaches past today.
 *
 * react-date-range knows none of the three. It starts every week on Sunday and names months in
 * English whatever the site says; its presets are worked out once, when the script loads (a tab
 * left open past midnight kept yesterday's "Today"), and "This Week" / "This Month" end on a day
 * that has not come yet; and it lets any day up to twenty years ahead be picked, for lists of
 * payments that have already happened.
 *
 * Every date here is a LOCAL date. `new Date( 'YYYY-MM-DD' )` is UTC midnight, the day before for
 * anyone west of Greenwich, and `toISOString()` is the UTC day, yesterday until 6 a.m. in UTC+6.
 */
import { enUS } from 'date-fns/locale';

const DAY = 24 * 60 * 60 * 1000;

/**
 * Local midnight of a day.
 *
 * @param {Date} [date] A moment; now when omitted.
 * @return {Date} That day at 00:00 local time.
 */
export const startOfLocalDay = ( date = new Date() ) =>
	new Date( date.getFullYear(), date.getMonth(), date.getDate() );

/**
 * The site's timezone, as WordPress hands it to scripts (`wp.date`, from
 * Settings → General → Timezone): a named zone ("Asia/Dhaka") or, for a site set
 * to a plain UTC offset, the offset in hours.
 *
 * @param {Object} [source] `wp.date.getSettings().timezone`; read from the page when omitted.
 * @return {{name: string, offset: number|null}} The zone; '' and null when the page gives none.
 */
export const siteTimezone = ( source ) => {
	const zone =
		source ??
		( typeof window !== 'undefined'
			? window.wp?.date?.getSettings?.()?.timezone
			: undefined ) ??
		{};
	const name = typeof zone.string === 'string' ? zone.string.trim() : '';
	const offset = Number( zone.offset );
	return {
		name,
		offset:
			zone.offset !== undefined &&
			zone.offset !== null &&
			zone.offset !== '' &&
			Number.isFinite( offset )
				? offset
				: null,
	};
};

/**
 * Today on the SITE's calendar, as a local-midnight date.
 *
 * The lists and reports are filtered by the site's day (payments are stored in
 * site time), but "today" was the browser's day. An administrator whose computer
 * is in another timezone got, for some hours around midnight, a "Today" preset
 * for a day the site had not reached or had already left, and the rule "no day
 * after today" cut at the wrong day. The date is worked out from the clock each
 * time, so a tab left open past the site's midnight moves on with it.
 *
 * The result carries the site's calendar date in LOCAL parts, like every date
 * here: it is a day, not an instant.
 *
 * @param {Date}   [now]      The instant; now when omitted.
 * @param {Object} [timezone] siteTimezone(); read from the page when omitted.
 * @return {Date} The site's today at 00:00 local time (the browser's today when the site's
 *                timezone cannot be read).
 */
export const siteToday = ( now = new Date(), timezone = siteTimezone() ) => {
	if ( timezone?.name ) {
		try {
			const parts = new Intl.DateTimeFormat( 'en-US', {
				timeZone: timezone.name,
				year: 'numeric',
				month: 'numeric',
				day: 'numeric',
			} ).formatToParts( now );
			const part = ( type ) =>
				Number( parts.find( ( item ) => item.type === type )?.value );
			const date = new Date(
				part( 'year' ),
				part( 'month' ) - 1,
				part( 'day' )
			);
			if ( ! isNaN( date.getTime() ) ) {
				return date;
			}
		} catch ( error ) {
			// A zone name this browser does not know: the offset, below.
		}
	}
	if ( timezone?.offset !== null && timezone?.offset !== undefined ) {
		const shifted = new Date(
			now.getTime() + timezone.offset * 60 * 60 * 1000
		);
		return new Date(
			shifted.getUTCFullYear(),
			shifted.getUTCMonth(),
			shifted.getUTCDate()
		);
	}
	return startOfLocalDay( now );
};

/**
 * A day some days away from another, at local midnight.
 *
 * Built from calendar parts, not by adding 24-hour blocks: a day is 23 or 25
 * hours long where the clocks change.
 *
 * @param {Date}   date A day.
 * @param {number} days Days to add (negative: back).
 * @return {Date} The day.
 */
export const addLocalDays = ( date, days ) =>
	new Date( date.getFullYear(), date.getMonth(), date.getDate() + days );

/**
 * A local date as `YYYY-MM-DD`.
 *
 * @param {Date} date A date.
 * @return {string} The day, '' for no valid date.
 */
export const toIsoDate = ( date ) => {
	if ( ! ( date instanceof Date ) || isNaN( date.getTime() ) ) {
		return '';
	}
	const month = String( date.getMonth() + 1 ).padStart( 2, '0' );
	const day = String( date.getDate() ).padStart( 2, '0' );
	return `${ date.getFullYear() }-${ month }-${ day }`;
};

/**
 * `YYYY-MM-DD` as a local-midnight date.
 *
 * @param {*} value The day.
 * @return {Date|null} The date, null when it is not one.
 */
export const parseLocalDate = ( value ) => {
	const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec( String( value ?? '' ) );
	if ( ! parts ) {
		return null;
	}
	const date = new Date(
		Number( parts[ 1 ] ),
		Number( parts[ 2 ] ) - 1,
		Number( parts[ 3 ] )
	);
	return isNaN( date.getTime() ) ? null : date;
};

/**
 * The last so-many days up to today, both ends as local `YYYY-MM-DD`.
 *
 * @param {number} days    Days before today the range starts.
 * @param {Date}   [today] Today, at local midnight; the site's today when omitted.
 * @return {{start: string, end: string}} The range.
 */
export const lastDaysRange = ( days, today = siteToday() ) => {
	return {
		start: toIsoDate( addLocalDays( today, -days ) ),
		end: toIsoDate( today ),
	};
};

/**
 * Whether two dates are the same local day.
 *
 * @param {Date} a A date.
 * @param {Date} b Another.
 * @return {boolean} Same day.
 */
export const isSameLocalDay = ( a, b ) =>
	toIsoDate( a ) !== '' && toIsoDate( a ) === toIsoDate( b );

/**
 * The preset ranges, worked out from today each time they are asked for.
 *
 * "This Week" and "This Month" end TODAY, not at the week's or month's end:
 * nothing has been paid on a day that has not come.
 *
 * @param {Date}   today        Today, at local midnight.
 * @param {number} weekStartsOn The week's first day, 0 (Sunday) to 6.
 * @return {Array<{key: string, startDate: Date, endDate: Date}>} Six ranges.
 */
export const presetRanges = ( today, weekStartsOn = 0 ) => {
	const sinceWeekStart = ( today.getDay() - weekStartsOn + 7 ) % 7;
	const weekStart = addLocalDays( today, -sinceWeekStart );
	const monthStart = new Date( today.getFullYear(), today.getMonth(), 1 );
	const yesterday = addLocalDays( today, -1 );

	return [
		{ key: 'today', startDate: today, endDate: today },
		{ key: 'yesterday', startDate: yesterday, endDate: yesterday },
		{ key: 'thisWeek', startDate: weekStart, endDate: today },
		{
			key: 'lastWeek',
			startDate: addLocalDays( weekStart, -7 ),
			endDate: addLocalDays( weekStart, -1 ),
		},
		{ key: 'thisMonth', startDate: monthStart, endDate: today },
		{
			key: 'lastMonth',
			startDate: new Date( today.getFullYear(), today.getMonth() - 1, 1 ),
			endDate: addLocalDays( monthStart, -1 ),
		},
	];
};

/**
 * The "days up to today" box: its range for a typed number, and the number it
 * shows for a range. The library's own is worked out from the day the script
 * loaded.
 *
 * @param {Date} today Today, at local midnight.
 * @return {{range: Function, getCurrentValue: Function}} The box's two rules.
 */
export const daysUpToToday = ( today ) => ( {
	range: ( value ) => ( {
		startDate: addLocalDays(
			today,
			-( Math.max( Number( value ) || 1, 1 ) - 1 )
		),
		endDate: today,
	} ),
	getCurrentValue: ( range ) => {
		if ( ! isSameLocalDay( range?.endDate, today ) ) {
			return '-';
		}
		if ( ! range?.startDate ) {
			return '∞';
		}
		return (
			Math.round(
				( today.getTime() -
					startOfLocalDay( range.startDate ).getTime() ) /
					DAY
			) + 1
		);
	},
} );

/**
 * The calendar's first day: 1 January of the year of the oldest row, and never
 * later than 1 January of last year.
 *
 * There is nothing to show before the oldest row, and without a first day a
 * typed "Nov 5, 26" was the year 26, "99999 days up to today" began in 1753, and
 * the year grid ran a hundred years back. Last year is always kept, so that
 * "Last Month" has somewhere to go in January and on a site with no rows yet.
 *
 * @param {Date} oldest The oldest row's day (today when there is none).
 * @param {Date} today  Today, at local midnight.
 * @return {Date} The first day that can be picked.
 */
export const calendarFloor = ( oldest, today ) => {
	const lastYear = today.getFullYear() - 1;
	const oldestYear =
		oldest instanceof Date && ! isNaN( oldest.getTime() )
			? oldest.getFullYear()
			: lastYear;
	return new Date( Math.min( oldestYear, lastYear ), 0, 1 );
};

/**
 * A picked range held inside the calendar: neither end past today, neither
 * before the calendar's first day.
 *
 * The calendar's `minDate` / `maxDate` stop a click on a day outside them; a
 * typed date, the "days up to today" box and a range handed in from elsewhere
 * do not pass through them.
 *
 * `nudge` is for the typed date. The library's date box keeps the text that was
 * typed until it is handed a date with ANOTHER time value, so a typed "Jan 5,
 * 2031" cut back to a today the box already showed stayed on screen. A cut end
 * is the bound plus `nudge` milliseconds: the same day to every rule here, a
 * new value to the box. Pass a different one each time.
 *
 * @param {{startDate: Date, endDate: Date}} range   A range.
 * @param {Date|null}                        floor   The first day, null for none.
 * @param {Date}                             today   Today, at local midnight.
 * @param {number}                           [nudge] Milliseconds added to a cut end.
 * @return {{startDate: Date, endDate: Date}} The range, cut at both bounds.
 */
export const clampToCalendar = ( range, floor, today, nudge = 0 ) => {
	const cut = ( date ) => {
		if ( ! ( date instanceof Date ) || isNaN( date.getTime() ) ) {
			return date;
		}
		if ( date.getTime() > today.getTime() + 999 ) {
			return new Date( today.getTime() + nudge );
		}
		if ( floor && date.getTime() < floor.getTime() ) {
			return new Date( floor.getTime() + nudge );
		}
		return date;
	};
	return {
		startDate: cut( range?.startDate ),
		endDate: cut( range?.endDate ),
	};
};

/**
 * A picked range with neither end past today (no first day).
 *
 * @param {{startDate: Date, endDate: Date}} range   A range.
 * @param {Date}                             today   Today, at local midnight.
 * @param {number}                           [nudge] See clampToCalendar().
 * @return {{startDate: Date, endDate: Date}} The range, cut at today.
 */
export const clampToToday = ( range, today, nudge = 0 ) =>
	clampToCalendar( range, null, today, nudge );

/**
 * The range after a date was typed in the START box.
 *
 * The library answers any typed start with a one-day range on the typed day:
 * the end that was there is thrown away, also when the typed start is inside
 * the range ("Oct 1 - Oct 31", start retyped as Oct 10, became Oct 10 alone).
 * The end is kept. A start typed AFTER the end puts the two in order, which is
 * what the library itself does with an end typed before the start: the two
 * dates are the range's two ends, whichever box they were typed in.
 *
 * `nudge`: when the two change places the start box holds the typed text and
 * has to be handed another value to print (see clampToCalendar()).
 *
 * @param {{startDate: Date, endDate: Date}} previous The range before.
 * @param {{startDate: Date, endDate: Date}} next     The range the library made.
 * @param {number}                           [nudge]  Milliseconds added to a moved end.
 * @return {{startDate: Date, endDate: Date}} The range to keep.
 */
export const typedStartRange = ( previous, next, nudge = 0 ) => {
	const end = previous?.endDate;
	if (
		! isSameLocalDay( next?.startDate, next?.endDate ) ||
		! ( end instanceof Date ) ||
		isNaN( end.getTime() )
	) {
		return next;
	}
	return startOfLocalDay( next.startDate ).getTime() <=
		startOfLocalDay( end ).getTime()
		? { startDate: next.startDate, endDate: end }
		: {
				startDate: new Date( startOfLocalDay( end ).getTime() + nudge ),
				endDate: next.startDate,
		  };
};

/**
 * The range after a date was typed in the END box.
 *
 * An end typed before the start is put in order by the library, with the old
 * start as the new end, except when the range was a single day: then it
 * answers with the typed day alone. The same rule for both: the typed date and
 * the old start are the range's two ends.
 *
 * `nudge`: the end box holds the typed text, and for a one-day range its date
 * is the day it already had; it has to be handed another value to print.
 *
 * @param {{startDate: Date, endDate: Date}} previous The range before.
 * @param {{startDate: Date, endDate: Date}} next     The range the library made.
 * @param {number}                           [nudge]  Milliseconds added to the moved end.
 * @return {{startDate: Date, endDate: Date}} The range to keep.
 */
export const typedEndRange = ( previous, next, nudge = 0 ) => {
	const start = previous?.startDate;
	const typed = next?.startDate;
	if (
		! ( start instanceof Date ) ||
		isNaN( start.getTime() ) ||
		! ( typed instanceof Date ) ||
		isNaN( typed.getTime() ) ||
		startOfLocalDay( typed ).getTime() >= startOfLocalDay( start ).getTime()
	) {
		return next;
	}
	return {
		startDate: typed,
		endDate: new Date( startOfLocalDay( start ).getTime() + nudge ),
	};
};

const isNameList = ( list, length ) =>
	Array.isArray( list ) &&
	list.length === length &&
	list.every( ( name ) => typeof name === 'string' && name.trim() !== '' );

/**
 * The site's week start and month / day names, as WordPress hands them to scripts (`wp.date`,
 * from Settings → General and the user's language).
 *
 * @param {Object} [source] `wp.date.getSettings().l10n`; read from the page when omitted.
 * @return {{weekStartsOn: number|null, months: string[]|null, monthsShort: string[]|null, weekdays: string[]|null, weekdaysShort: string[]|null}} What is usable of it.
 */
export const siteCalendarSettings = ( source ) => {
	const l10n =
		source ??
		( typeof window !== 'undefined'
			? window.wp?.date?.getSettings?.()?.l10n
			: undefined ) ??
		{};
	const start = Number( l10n.startOfWeek );
	const months =
		isNameList( l10n.months, 12 ) && isNameList( l10n.monthsShort, 12 );
	const days =
		isNameList( l10n.weekdays, 7 ) && isNameList( l10n.weekdaysShort, 7 );

	return {
		weekStartsOn:
			l10n.startOfWeek !== undefined &&
			l10n.startOfWeek !== null &&
			l10n.startOfWeek !== '' &&
			Number.isInteger( start ) &&
			start >= 0 &&
			start <= 6
				? start
				: null,
		months: months ? l10n.months : null,
		monthsShort: months ? l10n.monthsShort : null,
		weekdays: days ? l10n.weekdays : null,
		weekdaysShort: days ? l10n.weekdaysShort : null,
	};
};

/**
 * A date-fns `localize` function over a wide and a short list of names.
 *
 * @param {string[]} wide  Full names.
 * @param {string[]} short Short names.
 * @return {Function} `( index, { width } ) => name`.
 */
const localizer =
	( wide, short ) =>
	( index, { width } = {} ) =>
		( width === 'wide' ? wide : short )[ index ];

/**
 * A date-fns `match` function over the same names, so that a date the calendar
 * printed can be typed back in. The longest name is tried first ("March" before
 * "Mar").
 *
 * @param {string[]} wide  Full names.
 * @param {string[]} short Short names.
 * @return {Function} `( text, options ) => { value, rest } | null`.
 */
const matcher = ( wide, short ) => {
	const names = [ ...wide, ...short ]
		.map( ( name, position ) => ( {
			name: name.toLowerCase(),
			index: position % wide.length,
		} ) )
		.sort( ( a, b ) => b.name.length - a.name.length );

	return ( text, options = {} ) => {
		const lower = String( text ).toLowerCase();
		const found = names.find( ( { name } ) => lower.startsWith( name ) );
		if ( ! found ) {
			return null;
		}
		return {
			value: options.valueCallback
				? options.valueCallback( found.index )
				: found.index,
			rest: String( text ).slice( found.name.length ),
		};
	};
};

/**
 * The calendar's date-fns locale: English, with the site's names and week start
 * laid over it where the site gives them.
 *
 * @param {Object} settings siteCalendarSettings().
 * @param {Object} [base]   The locale underneath.
 * @return {Object} A date-fns locale.
 */
export const calendarLocale = ( settings, base = enUS ) => {
	const { weekStartsOn, months, monthsShort, weekdays, weekdaysShort } =
		settings ?? {};
	const hasWeekStart = weekStartsOn !== null && weekStartsOn !== undefined;

	if ( ! months && ! weekdays && ! hasWeekStart ) {
		return base;
	}

	return {
		...base,
		localize: {
			...base.localize,
			...( months && { month: localizer( months, monthsShort ) } ),
			...( weekdays && { day: localizer( weekdays, weekdaysShort ) } ),
		},
		match: {
			...base.match,
			...( months && { month: matcher( months, monthsShort ) } ),
			...( weekdays && { day: matcher( weekdays, weekdaysShort ) } ),
		},
		options: {
			...base.options,
			...( hasWeekStart && { weekStartsOn } ),
		},
	};
};

let pageLocale;

/**
 * The page's calendar locale, built once: the picker re-reads its month names
 * whenever it is handed a different locale object.
 *
 * @return {Object} A date-fns locale.
 */
export const siteCalendarLocale = () => {
	if ( ! pageLocale ) {
		pageLocale = calendarLocale( siteCalendarSettings() );
	}
	return pageLocale;
};

/**
 * A date as the calendars' buttons word it: "Nov 05, 2026", month in the
 * locale's short name.
 *
 * @param {Date}   date     A date.
 * @param {Object} [locale] A date-fns locale.
 * @return {string} The label, '' for no valid date.
 */
export const shortDateLabel = ( date, locale = enUS ) => {
	if ( ! ( date instanceof Date ) || isNaN( date.getTime() ) ) {
		return '';
	}
	const month = locale.localize.month( date.getMonth(), {
		width: 'abbreviated',
	} );
	return `${ month } ${ String( date.getDate() ).padStart(
		2,
		'0'
	) }, ${ date.getFullYear() }`;
};

/**
 * A date as a screen reader should hear a day of the calendar: "Monday,
 * November 30, 2026", in the locale's names. The library's day buttons hold
 * only the number.
 *
 * @param {Date}   date     A date.
 * @param {Object} [locale] A date-fns locale.
 * @return {string} The name, '' for no valid date.
 */
export const longDateLabel = ( date, locale = enUS ) => {
	if ( ! ( date instanceof Date ) || isNaN( date.getTime() ) ) {
		return '';
	}
	const weekday = locale.localize.day( date.getDay(), { width: 'wide' } );
	const month = locale.localize.month( date.getMonth(), { width: 'wide' } );
	return `${ weekday }, ${ month } ${ date.getDate() }, ${ date.getFullYear() }`;
};

/**
 * A date as the typed-date boxes read it: "Nov 5, 2026" (`MMM d, yyyy`), month
 * in the locale's short name. Shown as the example when a typed date cannot be
 * read.
 *
 * @param {Date}   date     A date.
 * @param {Object} [locale] A date-fns locale.
 * @return {string} The example, '' for no valid date.
 */
export const typedDateExample = ( date, locale = enUS ) => {
	if ( ! ( date instanceof Date ) || isNaN( date.getTime() ) ) {
		return '';
	}
	const month = locale.localize.month( date.getMonth(), {
		width: 'abbreviated',
	} );
	return `${ month } ${ date.getDate() }, ${ date.getFullYear() }`;
};

/**
 * A range as a button words it: one date for a single day, "from - to"
 * otherwise.
 *
 * @param {Date}   from     First day.
 * @param {Date}   to       Last day.
 * @param {Object} [locale] A date-fns locale.
 * @return {string} The label, '' when either end is no date.
 */
export const rangeLabel = ( from, to, locale = enUS ) => {
	const start = shortDateLabel( from, locale );
	const end = shortDateLabel( to, locale );
	if ( ! start || ! end ) {
		return '';
	}
	return start === end ? start : `${ start } - ${ end }`;
};
