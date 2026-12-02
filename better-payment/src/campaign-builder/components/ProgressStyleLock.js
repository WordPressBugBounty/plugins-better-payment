import { __ } from '@wordpress/i18n';
import ProCrownIcon from './ProCrownIcon';

/**
 * The Progress Bar's "Style" on a free install: the bar (what the element
 * draws) and the thermometer, which is Pro's, behind an upgrade prompt.
 *
 * Free UI only — the thermometer ships in Pro, which replaces this control's
 * schema entry with its own. Shown only while Pro is NOT active, so a Pro
 * owner on an older Pro is never sold what they already own.
 *
 * Reuses DonationModeLock's `.bp-cb-mode-lock` styles: same two-card choice.
 *
 * @param {Object}   props
 * @param {Function} props.onRequestUpgrade Opens the upgrade modal.
 */
export default function ProgressStyleLock( { onRequestUpgrade } ) {
	// A group, not a radiogroup: the Pro option is a button.
	return (
		<div
			className="bp-cb-mode-lock"
			role="group"
			aria-label={ __( 'Progress style', 'better-payment' ) }
		>
			<label className="bp-cb-mode-lock__option is-active">
				<input
					type="radio"
					checked
					readOnly
					name="bp-cb-progress-style-lock"
				/>
				{ __( 'Bar', 'better-payment' ) }
			</label>
			<button
				type="button"
				className="bp-cb-mode-lock__option bp-cb-mode-lock__option--pro"
				onClick={ () => onRequestUpgrade?.( 'progress_thermometer' ) }
			>
				{ __( 'Thermometer', 'better-payment' ) }
				<ProCrownIcon />
			</button>
		</div>
	);
}
