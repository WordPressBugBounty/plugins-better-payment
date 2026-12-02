import { __ } from '@wordpress/i18n';
import ProCrownIcon from './ProCrownIcon';

/**
 * "Amount Style" on a free install: the list of amounts (what the Donate Amount
 * element draws) and the "Cards" style, which is Pro's, behind an upgrade prompt.
 *
 * Free UI only — the cards themselves ship in Pro, which replaces this control's
 * schema entry with its own. Shown only while Pro is NOT active, so a Pro owner on
 * an older Pro is never sold what they already own (they see nothing here until
 * Pro is updated).
 *
 * @param {Object}   props
 * @param {Function} props.onRequestUpgrade Opens the upgrade modal.
 */
export default function TierStyleLock( { onRequestUpgrade } ) {
	// A group, not a radiogroup: the Pro option is a button that opens the
	// upgrade prompt, and a radiogroup may only hold radios.
	return (
		<div
			className="bp-cb-mode-lock"
			role="group"
			aria-label={ __( 'Amount Style', 'better-payment' ) }
		>
			<label className="bp-cb-mode-lock__option is-active">
				<input type="radio" checked readOnly name="bp-cb-tier-lock" />
				{ __( 'List', 'better-payment' ) }
			</label>
			<button
				type="button"
				className="bp-cb-mode-lock__option bp-cb-mode-lock__option--pro"
				onClick={ () => onRequestUpgrade?.( 'impact_cards' ) }
			>
				{ __( 'Cards', 'better-payment' ) }
				<ProCrownIcon />
			</button>
		</div>
	);
}
