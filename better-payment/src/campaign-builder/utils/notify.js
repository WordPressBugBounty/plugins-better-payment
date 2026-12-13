/**
 * A short notice at the foot of the builder: the toast the builder shows for its own
 * saves ("Campaign saved as draft.").
 *
 * An add-on's tab gets this function in its render props (`notify`), so what it tells the
 * author shows in the same place and looks the same. An add-on cannot show one by itself:
 * it is a bundle of its own, and its copy of the toast library does not reach the
 * builder's container.
 */
import { toast } from 'react-toastify';

/** How long a notice stays, in milliseconds, by kind. */
export const NOTICE_TIMES = { success: 3000, info: 3000, error: 4000 };

/**
 * The kind a notice is shown as: `success`, `error` or `info`; anything else is `info`.
 *
 * @param {string} kind What the caller asked for.
 * @return {string} A key of NOTICE_TIMES.
 */
export function noticeKind( kind ) {
	return Object.prototype.hasOwnProperty.call( NOTICE_TIMES, kind )
		? kind
		: 'info';
}

/**
 * The words of a notice: plain text, one line, or '' for nothing worth showing.
 *
 * @param {*} message What the caller passed.
 * @return {string} Text.
 */
export function noticeText( message ) {
	return typeof message === 'string' || typeof message === 'number'
		? String( message ).replace( /\s+/g, ' ' ).trim()
		: '';
}

/**
 * Show a notice. Nothing is shown without words.
 *
 * The message is shown as text: the toast is given a string, never markup.
 *
 * @param {string} kind    `success`, `error` or `info`.
 * @param {string} message What to say.
 * @return {boolean} Whether a notice was shown.
 */
export function notify( kind, message ) {
	const text = noticeText( message );
	if ( text === '' ) {
		return false;
	}

	const shown = noticeKind( kind );
	toast[ shown ]( text, { autoClose: NOTICE_TIMES[ shown ] } );

	return true;
}
