import { __ } from '@wordpress/i18n';

/**
 * Per-element upgrade content shown when a free user tries to add a Pro-only
 * element (Donors Wall, FAQ, Video). Copy is written to convert — it names the
 * concrete benefit of each widget, not just "this is Pro".
 */
const PRO_CONTENT = {
	donors_wall: {
		label: __( 'Donors Wall', 'better-payment' ),
		tagline: __(
			'Turn real donations into social proof.',
			'better-payment'
		),
		description: __(
			'Automatically showcase the people backing your campaign. Nothing builds trust — and inspires new donations — like a live wall of real supporters.',
			'better-payment'
		),
		benefits: [
			__(
				'Pulls real donors straight from your campaign payments',
				'better-payment'
			),
			__(
				'Donor avatars, names, and amounts — no manual entry',
				'better-payment'
			),
			__(
				'Vertical or horizontal layouts with full styling control',
				'better-payment'
			),
			__(
				'Proven to boost trust and conversion rates',
				'better-payment'
			),
		],
	},
	faq: {
		label: __( 'FAQ', 'better-payment' ),
		tagline: __(
			'Answer objections before they cost you a donation.',
			'better-payment'
		),
		description: __(
			'Add a clean, collapsible FAQ so donors get instant answers about how their money is used and whether payments are secure — the moments that make or break a gift.',
			'better-payment'
		),
		benefits: [
			__( 'Unlimited question & answer items', 'better-payment' ),
			__( 'Collapsible accordion or open-list styles', 'better-payment' ),
			__( 'Reduce support requests and hesitation', 'better-payment' ),
			__( 'Drag to reorder, fully customizable', 'better-payment' ),
		],
	},
	video: {
		label: __( 'Video', 'better-payment' ),
		tagline: __(
			'Tell your story in the format that converts best.',
			'better-payment'
		),
		description: __(
			'Embed a compelling campaign video to connect emotionally with supporters. Campaigns with video consistently raise more than those without.',
			'better-payment'
		),
		benefits: [
			__( 'Embed YouTube, Vimeo, or self-hosted MP4', 'better-payment' ),
			__(
				'Fully responsive with 16:9, 4:3, and 1:1 ratios',
				'better-payment'
			),
			__( 'Autoplay and player controls', 'better-payment' ),
			__( 'Increase engagement and time on page', 'better-payment' ),
		],
	},
	campaign_comments: {
		label: __( 'Comments', 'better-payment' ),
		tagline: __( 'Let supporters say why they give.', 'better-payment' ),
		description: __(
			'Show the messages donors leave with their donation, and let every visitor add a word of support. A page where people speak up for the cause is a page new donors trust.',
			'better-payment'
		),
		benefits: [
			__(
				'Donor messages appear by themselves, marked with a Donor badge',
				'better-payment'
			),
			__(
				'An optional comment form for every visitor, held for your approval',
				'better-payment'
			),
			__(
				'Reply as the organizer, and let visitors like a comment',
				'better-payment'
			),
			__(
				'Spam checks and moderation on the WordPress Comments screen',
				'better-payment'
			),
		],
	},
	// The Updates element, and the builder's locked Updates tab (Toolbar.js).
	campaign_updates: {
		label: __( 'Campaign Updates', 'better-payment' ),
		tagline: __( 'Tell donors what their gift did.', 'better-payment' ),
		description: __(
			'Write progress updates for a campaign and show them on its page as a timeline. Donors who see where the money went give again, and new visitors see a campaign that is alive.',
			'better-payment'
		),
		benefits: [
			__(
				'Write updates in the builder: title, text and a picture',
				'better-payment'
			),
			__(
				'Save a draft, publish now or schedule for later',
				'better-payment'
			),
			__(
				'Mark an update as a milestone, urgent or a thank you, and pin one to the top',
				'better-payment'
			),
			__(
				'Show them as a timeline, a list or cards, with "Load more"',
				'better-payment'
			),
		],
	},
	// The Donate Button's "Payment Form" choice (DonationModeLock.js).
	popup_form: {
		label: __( 'Popup Payment Form', 'better-payment' ),
		tagline: __(
			'Let donors give without leaving the campaign.',
			'better-payment'
		),
		description: __(
			'The Donate button opens a payment form right on the campaign page. No separate donation page to build, and one step less for every donor.',
			'better-payment'
		),
		benefits: [
			__(
				'Build the form in the Donate Button settings — no extra page',
				'better-payment'
			),
			__(
				'Choose and reorder the fields donors fill in',
				'better-payment'
			),
			__(
				'Stripe, PayPal and Paystack from your Better Payment settings',
				'better-payment'
			),
			__(
				'Donors return to the campaign and see their receipt there',
				'better-payment'
			),
		],
	},
	// The Donate Amount element's "Cards" style (TierStyleLock.js).
	impact_cards: {
		label: __( 'Impact Cards', 'better-payment' ),
		tagline: __( 'Show donors what each gift does.', 'better-payment' ),
		description: __(
			'Turn the list of amounts into cards: each one with its amount, a picture and what that gift pays for, all visible at once.',
			'better-payment'
		),
		benefits: [
			__( 'A picture for every amount', 'better-payment' ),
			__(
				'Every description visible before the donor picks',
				'better-payment'
			),
			__(
				'The picked card stands out in your campaign colour',
				'better-payment'
			),
			__(
				'Works with the popup payment form and every template',
				'better-payment'
			),
		],
	},
	// The locked Tablet / Mobile buttons above the Style and Advanced controls
	// (ResponsiveLock.js).
	responsive_styles: {
		label: __( 'Responsive Styling', 'better-payment' ),
		tagline: __(
			'Make every widget look right on every screen.',
			'better-payment'
		),
		description: __(
			'Set spacing, colours, borders and shadows separately for desktop, tablet and mobile, and preview each size right in the builder.',
			'better-payment'
		),
		benefits: [
			__( 'Per-device values for every style control', 'better-payment' ),
			__(
				'Preview the campaign at tablet and mobile width',
				'better-payment'
			),
			__(
				'Gradients, hover transitions and custom CSS',
				'better-payment'
			),
			__(
				'Desktop styles stay the fallback for smaller screens',
				'better-payment'
			),
		],
	},
	// The Progress Bar's locked "Thermometer" style (ProgressStyleLock.js).
	progress_thermometer: {
		label: __( 'Donation Thermometer', 'better-payment' ),
		tagline: __(
			'Show progress the way every fundraiser recognises.',
			'better-payment'
		),
		description: __(
			'Turn the Progress Bar into a fundraising thermometer that fills as donations come in, straight from your live campaign totals.',
			'better-payment'
		),
		benefits: [
			__( 'Vertical or horizontal thermometer', 'better-payment' ),
			__( 'Milestone marks at 25, 50 and 75%', 'better-payment' ),
			__( 'Goal reached and campaign ended states', 'better-payment' ),
			__( 'Follows your template colours and fonts', 'better-payment' ),
		],
	},
	// The locked Effects row on the Advanced tab (EffectsLock.js).
	style_effects: {
		label: __( 'Style Effects', 'better-payment' ),
		tagline: __(
			'Give every widget a finish that stands out.',
			'better-payment'
		),
		description: __(
			'Gradient backgrounds, hover effects with smooth transitions, and your own CSS on any campaign widget.',
			'better-payment'
		),
		benefits: [
			__( 'Linear and radial gradients', 'better-payment' ),
			__(
				'Lift, grow or shrink on hover, with a transition',
				'better-payment'
			),
			__(
				'Custom CSS scoped to the widget with `selector`',
				'better-payment'
			),
			__(
				'Per-device values for desktop, tablet and mobile',
				'better-payment'
			),
		],
	},
};

const GENERIC = {
	label: __( 'Premium Element', 'better-payment' ),
	tagline: __( 'Unlock more ways to grow your campaign.', 'better-payment' ),
	description: __(
		'This element is part of Better Payment Pro.',
		'better-payment'
	),
	benefits: [],
};

/**
 * Copy for a locked Pro *template* card.
 *
 * The template's own label and description carry the pitch — they are the same
 * strings the card shows, so the modal continues the thing the user clicked
 * rather than restating a generic "this is Pro". The benefits below describe what
 * every Pro template has in common (the three Pro elements it is built from),
 * which is the actual reason the design cannot be handed over for free.
 *
 * @param {Object} tpl Template card from `betterPaymentCampaignData.templates`.
 * @return {Object} Content in the same shape as PRO_CONTENT's entries.
 */
const templateContent = ( tpl ) => ( {
	label: tpl?.label || __( 'Premium Template', 'better-payment' ),
	tagline: __(
		'A ready-made campaign design, included with Better Payment Pro.',
		'better-payment'
	),
	description:
		tpl?.description ||
		__(
			'This pre-built campaign layout is part of Better Payment Pro.',
			'better-payment'
		),
	benefits: [
		__(
			'Launch a complete, designed campaign page in one click',
			'better-payment'
		),
		__(
			'Built with the Pro elements — Donors Wall, FAQ and Video',
			'better-payment'
		),
		__(
			'Hand-tuned typography, colours and layout per template',
			'better-payment'
		),
		__(
			'Four premium templates, plus every future Pro addition',
			'better-payment'
		),
	],
} );

const CrownIcon = () => (
	<svg
		width="28"
		height="28"
		viewBox="0 0 24 24"
		fill="none"
		xmlns="http://www.w3.org/2000/svg"
		aria-hidden="true"
	>
		<path
			d="M3 7l4 4 5-6 5 6 4-4v10.5c0 .8-.7 1.5-1.5 1.5h-15c-.8 0-1.5-.7-1.5-1.5V7z"
			fill="currentColor"
		/>
	</svg>
);

const CheckIcon = () => (
	<svg
		width="16"
		height="16"
		viewBox="0 0 20 20"
		fill="none"
		xmlns="http://www.w3.org/2000/svg"
		aria-hidden="true"
	>
		<path
			d="M5 10.5l3 3 7-7.5"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
		/>
	</svg>
);

/**
 * @param {Object}           props
 * @param {string}           props.type     Element type key (donors_wall|faq|video). Ignored when `template` is given.
 * @param {Object|undefined} props.template Locked Pro template card — switches the modal to template copy.
 * @param {Function}         props.onClose  Close handler.
 */
export default function UpgradeModal( { type, template, onClose } ) {
	// `template` wins over `type` so a caller never has to invent a fake element
	// type for a template — the two upsells share the shell and nothing else.
	const content = template
		? templateContent( template )
		: PRO_CONTENT[ type ] || GENERIC;
	const upgradeUrl =
		window?.betterPaymentCampaignData?.upgradeUrl ||
		'https://wpdeveloper.com/in/upgrade-better-payment-pro';

	return (
		<div className="bp-cb-upgrade-overlay" onClick={ onClose }>
			<div
				className="bp-cb-upgrade-modal"
				onClick={ ( e ) => e.stopPropagation() }
				role="dialog"
				aria-modal="true"
			>
				<button
					className="bp-cb-upgrade-close"
					onClick={ onClose }
					aria-label={ __( 'Close', 'better-payment' ) }
				>
					✕
				</button>

				<div className="bp-cb-upgrade-header">
					<span className="bp-cb-upgrade-crown">
						<CrownIcon />
					</span>
					<span className="bp-cb-upgrade-pill">
						{ __( 'PRO', 'better-payment' ) }
					</span>
				</div>

				<h2 className="bp-cb-upgrade-title">
					{ /* translators: %s: element name */ }
					{ content.label }
				</h2>
				<p className="bp-cb-upgrade-tagline">{ content.tagline }</p>
				<p className="bp-cb-upgrade-desc">{ content.description }</p>

				{ content.benefits.length > 0 && (
					<ul className="bp-cb-upgrade-benefits">
						{ content.benefits.map( ( benefit, i ) => (
							<li key={ i }>
								<span className="bp-cb-upgrade-check">
									<CheckIcon />
								</span>
								<span>{ benefit }</span>
							</li>
						) ) }
					</ul>
				) }

				<div className="bp-cb-upgrade-actions">
					<a
						className="bp-cb-upgrade-cta"
						href={ upgradeUrl }
						target="_blank"
						rel="noopener noreferrer"
					>
						{ __( 'Upgrade to Pro', 'better-payment' ) }
					</a>
					<button
						type="button"
						className="bp-cb-upgrade-later"
						onClick={ onClose }
					>
						{ __( 'Maybe later', 'better-payment' ) }
					</button>
				</div>

				<p className="bp-cb-upgrade-footnote">
					{ template
						? __(
								'Unlock all four premium campaign templates, plus the Donors Wall, FAQ and Video elements.',
								'better-payment'
						  )
						: __(
								'Unlock Donors Wall, FAQ, Video and more premium campaign elements.',
								'better-payment'
						  ) }
				</p>
			</div>
		</div>
	);
}
