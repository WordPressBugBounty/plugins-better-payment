import { __ } from '@wordpress/i18n';

/**
 * What a campaign's goal counts — the builder's reading of the same rule PHP's
 * `Campaign\CampaignGoal` applies.
 *
 * - `amount`: money raised (`bpc_goal_amount`). The default: an empty or unknown
 *   type reads as `amount`, which is what every older campaign has.
 * - `donors`: unique people who gave.
 * - `donations`: approved donations.
 *
 * The two count goals share one target, `bpc_goal_count`, stored apart from the
 * amount so that switching the type and back never turns "500 donors" into "€500".
 */
export const GOAL_TYPES = [ 'amount', 'donors', 'donations' ];

/**
 * @param {Object} meta Campaign meta.
 * @return {string} One of GOAL_TYPES.
 */
export function goalType( meta ) {
	const type = String( meta?.bpc_goal_type ?? '' )
		.trim()
		.toLowerCase();

	return GOAL_TYPES.includes( type ) ? type : 'amount';
}

/**
 * @param {Object} meta Campaign meta.
 * @return {boolean} True when the goal counts people or donations, not money.
 */
export function isCountGoal( meta ) {
	return goalType( meta ) !== 'amount';
}

/**
 * The target in the unit of the goal's type. 0 = no goal.
 *
 * @param {Object} meta Campaign meta.
 * @return {number} Amount, or a whole count.
 */
export function goalTarget( meta ) {
	if ( isCountGoal( meta ) ) {
		const count = Math.floor( Number( meta?.bpc_goal_count ) );

		return Number.isFinite( count ) && count > 0 ? count : 0;
	}

	const amount = parseFloat( meta?.bpc_goal_amount );

	return Number.isFinite( amount ) && amount > 0 ? amount : 0;
}

/**
 * @param {Object} meta Campaign meta.
 * @return {boolean} True when there is a goal to measure progress against.
 */
export function hasGoal( meta ) {
	return goalTarget( meta ) > 0;
}

/**
 * The goal types as the Settings select lists them.
 *
 * @return {Array<{value: string, label: string}>} Options.
 */
export function goalTypeOptions() {
	return [
		{ value: 'amount', label: __( 'Amount raised', 'better-payment' ) },
		{ value: 'donors', label: __( 'Number of donors', 'better-payment' ) },
		{
			value: 'donations',
			label: __( 'Number of donations', 'better-payment' ),
		},
	];
}

/**
 * The goal types as the Settings tab's segmented control names them: one word
 * each, so three fit side by side. The hint under the control says the rest.
 *
 * @return {Array<{value: string, label: string}>} Options.
 */
export function goalTypeChoices() {
	return [
		{ value: 'amount', label: __( 'Amount', 'better-payment' ) },
		{ value: 'donors', label: __( 'Donors', 'better-payment' ) },
		{ value: 'donations', label: __( 'Donations', 'better-payment' ) },
	];
}

/**
 * The label of the count target field for a count goal.
 *
 * @param {Object} meta Campaign meta.
 * @return {string} Label.
 */
export function goalCountLabel( meta ) {
	return goalType( meta ) === 'donors'
		? __( 'Campaign Goal (donors)', 'better-payment' )
		: __( 'Campaign Goal (donations)', 'better-payment' );
}

/**
 * How far the campaign has come, in the unit of its goal: money raised, unique
 * donors or approved donations. PHP's `CampaignGoal::reached()`.
 *
 * @param {Object} meta  Campaign meta.
 * @param {Object} stats The campaign's stats as the REST response carries them.
 * @return {number} 0 when the stats are missing.
 */
export function goalReached( meta, stats ) {
	const keys = {
		amount: 'total_raised',
		donors: 'donor_count',
		donations: 'donation_count',
	};
	const reached = Number( stats?.[ keys[ goalType( meta ) ] ] );

	return Number.isFinite( reached ) && reached > 0 ? reached : 0;
}

/**
 * What a goal field keeps of a typed value: a goal is never negative.
 *
 * `min="0"` only stops the spin buttons; a typed "-5" reached the store, the
 * save and the field again. An empty or half-typed value passes through, so
 * the field stays editable.
 *
 * @param {string} value The input's value.
 * @return {string} The value, or '' for a negative number.
 */
export function goalInputValue( value ) {
	const text = String( value ?? '' );

	return Number( text ) < 0 ? '' : text;
}

/**
 * A stored goal target as the Settings field shows it: no goal is an empty
 * field (its placeholder), not a typed-looking "0".
 *
 * @param {*} value `bpc_goal_amount` or `bpc_goal_count` as loaded.
 * @return {*} '' for 0, '' or a non-number; the value otherwise.
 */
export function goalFieldValue( value ) {
	const number = Number( value );

	return Number.isFinite( number ) && number > 0 ? value : '';
}

/**
 * A goal field's value one step up or down (its − / + buttons, the arrow keys).
 *
 * Whole units, with the cents kept (12.5 → 13.5), never below zero. Stepping
 * down to nothing is no goal, an empty field, like `goalFieldValue()`. A count
 * is a whole number, so a stray fraction is dropped first.
 *
 * @param {*}       value The field's value.
 * @param {number}  by    Steps: 1, -1, or ±10 with Shift.
 * @param {boolean} whole True for a count goal (donors, donations).
 * @return {string} The new value for the field.
 */
export function stepGoal( value, by, whole = false ) {
	const current = Number( value );
	const from = Number.isFinite( current ) && current > 0 ? current : 0;
	const next = ( whole ? Math.floor( from ) : from ) + by;
	if ( ! Number.isFinite( next ) || next <= 0 ) {
		return '';
	}

	// Two decimals at most: 0.1 + 1 is 1.1, not 1.1000000000000001.
	return String( Math.round( next * 100 ) / 100 );
}

/**
 * Whether a goal field can step down: it holds something above zero.
 *
 * @param {*} value The field's value.
 * @return {boolean} True when − has somewhere to go.
 */
export function canStepDown( value ) {
	const current = Number( value );

	return Number.isFinite( current ) && current > 0;
}
