import { __ } from '@wordpress/i18n';
import { hasGoal, isCountGoal } from './campaignGoal';

/**
 * The note under the Progress Bar's settings, matched to what the bar shows.
 *
 * The renderer prints the Donated and Goal figures only when the campaign has a
 * goal, and the bar has nothing to fill without one. The note used to say the
 * opposite ("the goal amount displays as 0 and the donated percentage stays at
 * 0%"), which described a version that printed "Goal: $0".
 *
 * @param {Object} meta Campaign meta.
 * @return {string} Note text.
 */
export function progressBarNote( meta ) {
	if ( hasGoal( meta ) && isCountGoal( meta ) ) {
		return __(
			'The bar fills as donations come in. Its goal is the Campaign Goal in Settings → Goal, counted in donors or donations.',
			'better-payment'
		);
	}

	if ( hasGoal( meta ) ) {
		return __(
			'The bar fills as donations come in. Its goal is the Campaign Goal Amount in Settings → Goal.',
			'better-payment'
		);
	}

	return __(
		'No campaign goal is set, so the bar stays empty and the Donated and Goal figures are hidden. Set a Campaign Goal in Settings → Goal to show progress.',
		'better-payment'
	);
}
