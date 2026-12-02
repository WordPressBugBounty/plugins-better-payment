/**
 * A horizontal rule between inspector controls.
 *
 * It replaces `__experimentalDivider` from `@wordpress/components`, which is
 * deprecated since WordPress 7.2 and removed in 7.4. A block inspector that
 * still imported it would render `undefined` there and throw.
 *
 * The markup and the look are the ones the core component printed for a plain
 * `<Divider />`: a zero-height `<hr>` with a one pixel bottom border in the
 * current text colour. The style is inline because the block editor loads no
 * stylesheet of ours for the sidebar.
 */
import React from 'react';

export const DIVIDER_STYLE = {
	border: 0,
	margin: 0,
	height: 0,
	width: 'auto',
	borderBottom: '1px solid currentColor',
};

const Divider = () => (
	<hr
		className="bp-inspector-divider"
		role="separator"
		aria-orientation="horizontal"
		style={ DIVIDER_STYLE }
	/>
);

export default Divider;
