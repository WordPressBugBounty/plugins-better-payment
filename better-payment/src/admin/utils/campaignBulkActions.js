/**
 * The Campaigns list's Bulk actions menu.
 */
import { __ } from '@wordpress/i18n';

/**
 * The actions a list view offers, with "Bulk actions" (no action) first: the
 * Trash view restores or deletes for good, every other view moves to the trash.
 *
 * @param {string} status The list's status filter (`trash`, `publish`, `draft`, '' …).
 * @return {Array<{value: string, label: string}>} Options.
 */
export function bulkActionOptions( status ) {
	const none = { value: '', label: __( 'Bulk actions', 'better-payment' ) };

	if ( status === 'trash' ) {
		return [
			none,
			{ value: 'restore', label: __( 'Restore', 'better-payment' ) },
			{
				value: 'delete',
				label: __( 'Delete Permanently', 'better-payment' ),
			},
		];
	}

	return [
		none,
		{ value: 'trash', label: __( 'Move to Trash', 'better-payment' ) },
	];
}

/**
 * A chosen action as a view keeps it: unchanged while the view offers it, none
 * (`''`) otherwise.
 *
 * @param {string} action The chosen action.
 * @param {string} status The list's status filter.
 * @return {string} The action, or `''`.
 */
export function keepBulkAction( action, status ) {
	return bulkActionOptions( status ).some(
		( option ) => option.value === action
	)
		? action
		: '';
}
