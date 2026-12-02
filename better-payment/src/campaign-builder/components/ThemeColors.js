import { useState, useMemo, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	backgroundFieldState,
	resolveThemeBackground,
	themeClassForKey,
} from '../utils/themeBackground';
import ColorPicker from './ColorPicker';
import Popover from './Popover';

// ── Theme Colors ──────────────────────────────────────────────────────────────
//
// Lives on the Settings tab. It was the Customize panel's Advanced tab until that
// tab became the per-element Advanced settings (spacing, background, border).

// Campaign background colour. The per-button colour lives on the Donate Button
// widget now (its "Button Color" control), not here.
//
// There is no flat default: an unset `bpc_color_background` means the template's
// theme paints the page, and the theme's own colour is read out of the loaded
// campaign CSS (utils/themeBackground.js). A hardcoded `#ffffff` here is what
// made every campaign report a white background it did not have, and made Reset
// write that white in as a real override.
const COLOR_FIELDS = [
	{
		key: 'bpc_color_background',
		label: __( 'Background', 'better-payment' ),
	},
];

/**
 * The campaign's theme colours, one row each: the colour and its value open the
 * picker, and an override has a "Theme default" button beside it that clears it
 * without opening anything.
 *
 * The picker hangs in the builder's `Popover`: it stays inside the viewport,
 * follows the row while the page scrolls, and closes on Escape or a click
 * outside. It used to be a panel placed once by hand, which did neither.
 *
 * @param {Object}   props
 * @param {Object}   props.meta      Builder meta.
 * @param {Function} props.dispatch  Store dispatch.
 * @param {boolean}  props.showTitle Draw the "Theme Colors" heading.
 * @return {JSX.Element} Rows.
 */
export default function ThemeColors( { meta, dispatch, showTitle = true } ) {
	const [ openKey, setOpenKey ] = useState( null );
	const swatchRefs = useRef( {} );
	const controlRefs = useRef( {} );
	// What Popover anchors to: the row's whole control, so a click on the swatch
	// or the value is the toggle and not "a click outside".
	const anchor = useRef( null );

	const update = ( key, val ) =>
		dispatch( { type: 'UPDATE_META', payload: { [ key ]: val } } );

	const toggle = ( key ) => {
		anchor.current = controlRefs.current[ key ] ?? null;
		setOpenKey( openKey === key ? null : key );
	};
	const close = () => {
		// Back to the swatch: the control itself is not focusable.
		swatchRefs.current[ openKey ]?.focus();
		setOpenKey( null );
	};

	// The theme's own page colour, probed out of the campaign CSS that is loaded
	// on this page — Lite's for the free themes, Pro's for its four. Recomputed
	// only when the campaign's template changes; the probe itself is cached per
	// theme class.
	const themeBackground = useMemo( () => {
		const themes = window.betterPaymentCampaignData?.templateThemes ?? {};
		return resolveThemeBackground(
			themeClassForKey( meta?.bpc_template_key, themes )
		);
	}, [ meta?.bpc_template_key ] );

	const activeField = COLOR_FIELDS.find( ( f ) => f.key === openKey );

	return (
		<div className="bp-theme-colors">
			{ /* The Settings tab's card already carries the heading. */ }
			{ showTitle && (
				<p className="bp-theme-colors__title">
					{ __( 'Theme Colors', 'better-payment' ) }
				</p>
			) }

			{ COLOR_FIELDS.map( ( { key, label } ) => {
				const field = backgroundFieldState( {
					override: meta[ key ],
					themeBackground,
				} );
				// A campaign whose theme paints nothing (a blank layout, a
				// pre-`-v2` design) inherits the site's background, so the row
				// says so instead of naming a colour nothing applies.
				const display =
					field.display || __( 'Theme default', 'better-payment' );
				return (
					<div key={ key } className="bp-theme-color-row">
						<span className="bp-theme-color-row__label">
							{ label }
						</span>
						<div
							className="bp-theme-color-row__control"
							ref={ ( el ) => {
								controlRefs.current[ key ] = el;
							} }
						>
							<button
								ref={ ( el ) => {
									swatchRefs.current[ key ] = el;
								} }
								type="button"
								className={ `bp-theme-color-row__swatch${
									openKey === key ? ' is-active' : ''
								}${ field.hasColor ? '' : ' is-unset' }` }
								style={
									field.hasColor
										? { background: field.hex }
										: undefined
								}
								aria-label={ label }
								aria-haspopup="dialog"
								aria-expanded={ openKey === key }
								title={
									field.isThemeDefault
										? __(
												'Set by the template theme — not overridden.',
												'better-payment'
										  )
										: undefined
								}
								onClick={ () => toggle( key ) }
							/>
							<input
								type="text"
								className={ `bp-theme-color-row__input${
									field.isThemeDefault ? ' is-inherited' : ''
								}` }
								value={ display }
								aria-label={ label }
								readOnly
								onClick={ () => toggle( key ) }
							/>
						</div>
						{ field.isThemeDefault ? (
							field.hasColor && (
								<span className="bp-theme-color-row__note">
									{ __(
										'From the template',
										'better-payment'
									) }
								</span>
							)
						) : (
							<button
								type="button"
								className="bp-theme-color-row__reset"
								onClick={ () => {
									update( key, '' );
									setOpenKey( null );
								} }
							>
								{ __( 'Theme default', 'better-payment' ) }
							</button>
						) }
					</div>
				);
			} ) }

			{ openKey && activeField && (
				<Popover
					anchorRef={ anchor }
					label={ activeField.label }
					width={ 270 }
					onClose={ close }
				>
					<ColorPicker
						value={ meta[ openKey ] || themeBackground }
						defaultValue={ themeBackground || '#ffffff' }
						onChange={ ( hex ) => update( openKey, hex ) }
						// Clears the override instead of writing the
						// theme's colour in as one: the theme owns the
						// background again, gradient wash included, and a
						// later template change follows the new theme.
						onReset={ () => update( openKey, '' ) }
						resetLabel={ __( 'Theme default', 'better-payment' ) }
						onClose={ close }
					/>
				</Popover>
			) }
		</div>
	);
}
