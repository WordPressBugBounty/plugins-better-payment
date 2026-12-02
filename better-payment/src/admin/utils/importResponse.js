/**
 * What the server said about a CSV import.
 *
 * The import handler answers the dialog with JSON: `{ success, data: { message, rows } }`.
 * A refused file is `success: false` with the reason. Anything else (a page of HTML,
 * an empty body) is not an answer from the handler: another plugin redirected the
 * request, or the session ended. That is a failure too. The dialog used to take any
 * answered request for a success, so a file that inserted no row was reported as
 * imported.
 */

/**
 * @param {*} body The decoded JSON body, or anything else when it was not JSON.
 * @param {{ success: string, failure: string }} fallback Texts for an answer with no message.
 * @return {{ ok: boolean, message: string, rows: number }} The outcome to show.
 */
export const importOutcome = ( body, fallback ) => {
	const message =
		typeof body?.data?.message === 'string' ? body.data.message.trim() : '';

	if ( body?.success === true ) {
		return {
			ok: true,
			message: message || fallback.success,
			rows: Number( body?.data?.rows ) || 0,
		};
	}

	return { ok: false, message: message || fallback.failure, rows: 0 };
};

/**
 * Read a fetch Response from the import handler.
 *
 * @param {Response} response The answer to the import request.
 * @param {{ success: string, failure: string }} fallback Texts for an answer with no message.
 * @return {Promise<{ ok: boolean, message: string, rows: number }>} The outcome to show.
 */
export const readImportResponse = async ( response, fallback ) => {
	let body = null;

	try {
		body = await response.json();
	} catch ( error ) {
		// Not JSON: not the handler's answer.
	}

	return importOutcome( body, fallback );
};
