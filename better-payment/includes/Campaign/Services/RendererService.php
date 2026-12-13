<?php

namespace Better_Payment\Lite\Campaign\Services;

use Better_Payment\Lite\Campaign\CampaignCurrency;
use Better_Payment\Lite\Campaign\CampaignGoal;
use Better_Payment\Lite\Campaign\CampaignLifecycle;
use Better_Payment\Lite\Campaign\CampaignStats;
use Better_Payment\Lite\Campaign\MetaBox;
use Better_Payment\Lite\Campaign\Templates\TemplateManager;
use Better_Payment\Lite\Campaign\Support\Money;
use Better_Payment\Lite\Campaign\Elements\ElementRegistry;
use Better_Payment\Lite\Campaign\Elements\ProElementPreview;
use Better_Payment\Lite\Campaign\Styles\ElementStyleCompiler;

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Renders campaign HTML from the column-based layout schema.
 *
 * Supports both the current column schema and the legacy flat-array format
 * (auto-migrated to a single 1-column layout on render).
 *
 * Used by:
 *   - Shortcode::render_campaign()
 *   - CampaignAPI preview endpoint
 *   - CampaignBlock server-side render
 */
class RendererService {

    /**
     * Render a full campaign.
     *
     * @param int        $campaign_id   The campaign post ID.
     * @param bool       $is_preview    True for an editor preview (the REST preview route,
     *                                  the block editor). Passed to every element and to
     *                                  `after_columns`. Never true on a visitor-facing page.
     * @param array|null $preview_layout Override layout JSON (used by preview endpoint).
     * @return string HTML output.
     */
    public static function render_campaign(
        int $campaign_id,
        bool $is_preview = false,
        ?array $preview_layout = null
    ): string {
        $post = get_post( $campaign_id );
        if ( ! $post || $post->post_type !== 'bp_campaign' ) {
            return '';
        }

        $meta  = MetaBox::get_all( $campaign_id );
        $stats = CampaignStats::get_stats( $campaign_id );

        $template_key  = $meta['bpc_template_key'] ?? '';
        $all_templates = TemplateManager::get_all();
        $theme_class   = ( $template_key && isset( $all_templates[ $template_key ]['theme_class'] ) )
            ? ' ' . sanitize_html_class( $all_templates[ $template_key ]['theme_class'] )
            : '';

        if ( $is_preview && $preview_layout !== null ) {
            $layout_data = self::normalize_layout( $preview_layout );
        } else {
            $raw = $meta['bpc_fields_layout'] ?? [];
            // A layout that was never saved (meta absent / '') is not a blank
            // template: normalize_layout() would turn it into one empty column and
            // the page would render nothing at all. Only a stored layout — even one
            // whose columns are deliberately empty — is rendered as-is.
            $layout_data = empty( $raw ) ? [] : self::normalize_layout( $raw );
        }

        $columns = isset( $layout_data['columns'] ) && is_array( $layout_data['columns'] ) ? $layout_data['columns'] : [];
        $layout  = isset( $layout_data['layout'] ) && is_string( $layout_data['layout'] ) ? $layout_data['layout'] : '1-column';

        // Fall back to default when there are no columns at all (including a layout
        // that was never saved). Blank templates (1-col, 2-col, 3-col) have columns
        // with empty elements arrays — that is intentional and must render as blank
        // to match the editor and preview.
        if ( empty( $columns ) ) {
            $layout_data = self::default_layout();
            $columns     = $layout_data['columns'];
            $layout      = $layout_data['layout'];
        }

        $color_style = self::generate_color_style( $meta, $campaign_id );
        $extra_class = self::css_class_attr( $meta );

        // The mobile "Donate" bar: one per page (the first campaign rendered), never
        // in a preview, and only when the page has an ask to jump to. A closed
        // campaign has none: its notice replaces the button and the amounts.
        $accepting  = CampaignLifecycle::ACCEPTING === CampaignLifecycle::state_from( $meta, CampaignGoal::reached( $meta, $stats ) );
        $ask_target = ( ! $is_preview && $accepting && ! self::$ask_bar_printed ) ? self::ask_target_id( $columns ) : '';
        $ask_anchor = 'bp-campaign-ask-' . $campaign_id;
        if ( '' !== $ask_target ) {
            self::$ask_bar_printed = true;
        }

        ob_start();
        ?>
        <div class="bp-campaign bp-campaign--<?php echo esc_attr( $layout ); ?> better-payment<?php echo esc_attr( $theme_class . $extra_class ); ?>"
             data-campaign-id="<?php echo esc_attr( $campaign_id ); ?>">
            <?php echo wp_kses( $color_style, [ 'style' => [] ] ); ?>
            <?php echo ElementStyleCompiler::style_tag( $columns, $campaign_id, $meta ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value is validated per control type and the CSS is refused if it contains '<' (ElementStyleCompiler::safe_css()); wp_kses() would turn a '>' combinator into '&gt;'. ?>
            <input type="hidden" class="better_payment_campaign_id"
                   value="<?php echo esc_attr( $campaign_id ); ?>">
            <input type="hidden" class="better_payment_campaign_currency"
                   value="<?php echo esc_attr( self::meta_currency( $meta ) ); ?>">
            <div class="bp-campaign-columns">
                <?php foreach ( $columns as $column ) :
                    if ( ! is_array( $column ) ) {
                        continue;
                    }
                    $col_style = 'width: ' . self::column_width( $column ) . ';';
                ?>
                    <div class="bp-campaign-column"
                         style="<?php echo esc_attr( $col_style ); ?>">
                        <?php
                        foreach ( self::column_elements( $column ) as $element ) {
                            if ( '' !== $ask_target && $ask_target === ( $element['id'] ?? '' ) ) {
                                // Where the mobile Donate bar jumps to: the top of the ask.
                                echo '<span class="bp-campaign-ask-anchor" id="' . esc_attr( $ask_anchor ) . '"></span>';
                            }
                            // Same flag as `after_columns` below, so a Donate Button an
                            // add-on turns into a popup trigger and the popup it opens
                            // are both printed, or neither is.
                            echo self::render_element( $element, $campaign_id, $post, $meta, $stats, $is_preview ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- render_element() returns HTML escaped where each element's markup is built.
                        }
                        ?>
                    </div>
                <?php endforeach; ?>
            </div>
            <?php if ( '' !== $ask_target ) : ?>
                <?php
                // A link, not a second Donate button: it takes the visitor to the
                // real one (amounts, minimum, an add-on's popup all live there).
                // Hidden by the base stylesheet; a theme shows it (the v3 themes, on
                // a phone), and fundraising-campaign.js hides it while the ask is
                // on screen. Without JavaScript it is still a working jump link.
                ?>
                <div class="bp-campaign-askbar" data-bp-ask="<?php echo esc_attr( $ask_anchor ); ?>">
                    <a class="bp-campaign-askbar__btn" href="#<?php echo esc_attr( $ask_anchor ); ?>"><?php echo esc_html( self::ask_bar_label( $columns ) ); ?></a>
                </div>
            <?php endif; ?>
            <?php
            /**
             * Fires inside the campaign wrapper, after its columns. Pro prints its
             * popup payment form here. It also fires for previews (`$is_preview`):
             * a listener that confirms payments or prints a live nonce must skip them.
             *
             * @param int   $campaign_id Campaign id.
             * @param array $meta        Campaign meta.
             * @param bool  $is_preview  Editor preview (builder, REST preview, block editor).
             */
            do_action( 'better_payment/campaign/after_columns', $campaign_id, $meta, $is_preview );
            ?>
        </div>
        <?php
        return ob_get_clean();
    }

    /**
     * Generate a scoped <style> block for campaign colour customisation.
     *
     * Only emits rules for colours that are explicitly set, so theme CSS remains
     * the default when a colour is empty. Uses !important to override any theme class.
     *
     * @param array $meta        Campaign meta (bpc_color_primary, background, …).
     * @param int   $campaign_id Scopes the selectors. 0 = isolated builder preview iframe.
     * @return string <style>…</style> or ''.
     */
    private static function generate_color_style( array $meta, int $campaign_id ): string {
        // Campaign background colour (set in the builder's Advanced tab). The
        // per-button colour is now a property of the Donate Button widget
        // (settings['button_color']), not a campaign-wide override.
        $background = ! empty( $meta['bpc_color_background'] ) ? sanitize_hex_color( $meta['bpc_color_background'] ) : '';

        // The campaign's primary colour as a custom property, for a theme whose
        // accent should follow the campaign rather than fix its own (the v3 AI
        // theme, whose colours the AI chooses). Nothing else reads it, so every
        // other theme renders exactly as before.
        $primary = ! empty( $meta['bpc_color_primary'] ) ? sanitize_hex_color( $meta['bpc_color_primary'] ) : '';

        if ( ! $background && ! $primary ) {
            return '';
        }

        // $campaign_id is typed int and both colours are validated hex — safe for CSS output.
        $scope = $campaign_id > 0
            ? '.bp-campaign[data-campaign-id="' . $campaign_id . '"]'
            : '.bp-campaign';

        $decls = '';
        if ( $background ) {
            $decls .= ' background-color: ' . $background . ' !important;';
        }
        if ( $primary ) {
            $decls .= ' --bp-campaign-accent: ' . $primary . ';';
        }

        return '<style>' . wp_strip_all_tags( $scope . ' {' . $decls . ' }' ) . '</style>';
    }

    /**
     * Whether this request has printed its mobile Donate bar. One per page: two
     * campaigns embedded on one page would otherwise stack two fixed bars.
     *
     * @var bool
     */
    private static $ask_bar_printed = false;

    /**
     * The element the mobile Donate bar jumps to: the first Donate Amount picker
     * (the ask starts with choosing an amount), else the first Donate Button.
     * '' when the layout has neither, and then no bar is printed.
     *
     * @since 2.5.0
     *
     * @param array $columns Layout columns.
     * @return string Element id, or ''.
     */
    public static function ask_target_id( array $columns ): string {
        $button = '';

        foreach ( $columns as $column ) {
            if ( ! is_array( $column ) ) {
                continue;
            }
            foreach ( self::column_elements( $column ) as $element ) {
                $id = isset( $element['id'] ) && is_string( $element['id'] ) ? $element['id'] : '';
                if ( '' === $id ) {
                    continue;
                }
                if ( 'donate_amount' === ( $element['type'] ?? '' ) ) {
                    return $id;
                }
                if ( '' === $button && 'donation_form' === ( $element['type'] ?? '' ) ) {
                    $button = $id;
                }
            }
        }

        return $button;
    }

    /**
     * The mobile Donate bar's label: the page's own Donate Button text, so the bar
     * and the button it leads to say the same thing. A cleared label falls back to
     * the default — the bar must say something.
     *
     * @since 2.5.0
     *
     * @param array $columns Layout columns.
     * @return string
     */
    public static function ask_bar_label( array $columns ): string {
        foreach ( $columns as $column ) {
            if ( ! is_array( $column ) ) {
                continue;
            }
            foreach ( self::column_elements( $column ) as $element ) {
                if ( 'donation_form' !== ( $element['type'] ?? '' ) ) {
                    continue;
                }
                $settings = isset( $element['settings'] ) && is_array( $element['settings'] ) ? $element['settings'] : [];
                $label    = trim( (string) ( $settings['button_label'] ?? $settings['button_text'] ?? '' ) );
                if ( '' !== $label ) {
                    return $label;
                }
            }
        }

        return __( 'Donate Now', 'better-payment' );
    }

    /**
     * Donate Amount pickers printed so far in this request, per campaign.
     *
     * @var array<int, int>
     */
    private static $amount_groups = [];

    /**
     * The id part of a Donate Amount picker's radio ids and group name: the campaign
     * id for its first picker on the page, `{id}-{n}` for every later one.
     *
     * @param int $campaign_id Campaign id.
     */
    /**
     * Index of the preselected suggested amount: the first item flagged
     * `is_default` with an amount above zero, or null when none is.
     *
     * @param array $amounts Suggested amounts (`[ [ 'amount' => …, 'is_default' => … ], … ]`).
     * @return int|null
     */
    public static function default_amount_index( array $amounts ) {
        foreach ( array_values( $amounts ) as $i => $item ) {
            if ( is_array( $item ) && ! empty( $item['is_default'] ) && floatval( $item['amount'] ?? 0 ) > 0 ) {
                return $i;
            }
        }
        return null;
    }

    /**
     * A suggested amount as the custom amount field's `value`: a plain number with
     * no thousands separator or currency (`type="number"` rejects both), and no
     * trailing `.00` — the same value the chip's radio carries.
     *
     * @param mixed $amount Stored amount.
     * @return string
     */
    public static function amount_input_value( $amount ): string {
        $amount = round( floatval( $amount ), 2 );
        if ( $amount <= 0 ) {
            return '';
        }
        return rtrim( rtrim( number_format( $amount, 2, '.', '' ), '0' ), '.' );
    }

    private static function amount_group_key( int $campaign_id ): string {
        $count = isset( self::$amount_groups[ $campaign_id ] ) ? self::$amount_groups[ $campaign_id ] + 1 : 1;

        self::$amount_groups[ $campaign_id ] = $count;

        return 1 === $count ? (string) $campaign_id : $campaign_id . '-' . $count;
    }

    /**
     * Whether a `better_payment/campaign/donate_button` attribute may be printed on
     * the button. Refuses event handlers (`on*`), which would run script, and the
     * attributes the button prints itself (`href`, `class`, `style`): a duplicate
     * is ignored by the browser, so it could only hide a change, never make one.
     *
     * @param string $name Attribute name, already reduced to `[a-z0-9_:-]`.
     */
    private static function is_allowed_donate_attribute( string $name ): bool {
        if ( '' === $name || 0 === strpos( $name, 'on' ) ) {
            return false;
        }

        return ! in_array( $name, [ 'href', 'class', 'style' ], true );
    }

    /**
     * Render a single element by type.
     *
     * @param array    $element     Element definition with type, settings.
     * @param int      $campaign_id
     * @param \WP_Post $post
     * @param array    $meta        Campaign meta from MetaBox::get_all().
     * @param array    $stats       Campaign stats from CampaignStats::get_stats().
     * @param bool     $is_preview  True when rendering for the builder canvas or the
     *                              template picker rather than a live campaign page.
     *                              Passed through to add-on elements as `$ctx['is_preview']`
     *                              so they can stand in sample content — data-driven
     *                              elements otherwise render an empty state in the
     *                              builder, leaving their settings with no visible
     *                              effect. Never true on the frontend.
     * @return string HTML output.
     */
    public static function render_element(
        array $element,
        int $campaign_id,
        \WP_Post $post,
        array $meta,
        array $stats,
        bool $is_preview = false
    ): string {
        // Stored layouts are data, not code: tolerate a malformed element rather
        // than raise a TypeError/notice on a live campaign page.
        $type     = isset( $element['type'] ) && is_string( $element['type'] ) ? $element['type'] : '';
        $settings = isset( $element['settings'] ) && is_array( $element['settings'] ) ? $element['settings'] : [];
        $el_id    = isset( $element['id'] ) && is_scalar( $element['id'] ) ? (string) $element['id'] : '';

        ob_start();

        switch ( $type ) {

            case 'campaign_title':
                $user_color  = self::css_hex_color( $settings['color'] ?? '' );
                $user_size   = self::css_font_size( $settings['font_size'] ?? '' );
                // isset(), not ! empty(): clearing the field is an instruction, not
                // an accident. Only a title that was never set at all falls back to
                // the campaign name — an emptied one stays empty (and the builder
                // shows a placeholder in its place so it can still be selected).
                $title_text  = isset( $settings['title'] ) ? (string) $settings['title'] : $post->post_title;
                $align       = in_array( $settings['align'] ?? '', [ 'left', 'center', 'right' ], true ) ? $settings['align'] : 'left';

                // A user-set value is emitted with !important so it wins over
                // template rules (some templates force the title colour/size with
                // !important). When unset we emit a plain default the template can
                // still override.
                $title_style  = '' !== $user_color ? 'color:' . $user_color . ' !important;' : 'color:#1a1a2e;';
                $title_style .= '' !== $user_size  ? 'font-size:' . $user_size . ' !important;' : 'font-size:32px;';
                $title_style .= self::decls_to_style( self::typography_common_decls( $settings ) );
                $title_style .= 'text-align:' . $align . ';';
                $title_style .= self::element_box_style( self::resolve_element_width( $settings ), $align );
                ?>
                <h2 class="bp-campaign-title" style="<?php echo esc_attr( $title_style ); ?>">
                    <?php echo esc_html( $title_text ); ?>
                </h2>
                <?php
                break;

            case 'campaign_description':
                // isset(), not ! empty(), for the same reason as the title above:
                // clearing the body means "no body", not "show the post content".
                $desc_headline = isset( $settings['headline'] ) ? (string) $settings['headline'] : '';
                $desc_content  = isset( $settings['content'] ) ? (string) $settings['content'] : $post->post_content;
                $desc_width    = self::resolve_element_width( $settings );
                $desc_align    = in_array( $settings['align'] ?? '', [ 'left', 'center', 'right' ], true ) ? $settings['align'] : 'left';

                if ( ! $desc_headline && ! $desc_content ) break;

                // Wrapper carries layout only. Typography is applied directly to the
                // headline and content elements (with !important) so it beats template
                // rules that target those elements specifically. The headline (title)
                // and the body each have their own independent typography set.
                $desc_wrap = 'width:' . $desc_width . '%;';
                if ( 'center' === $desc_align ) $desc_wrap .= 'margin:0 auto;';
                elseif ( 'right' === $desc_align ) $desc_wrap .= 'margin-left:auto;';

                // Title (headline) typography — its own set under the `title_`
                // prefixed keys. font-size IS applied here so the title can be
                // sized directly (empty leaves the template heading scale).
                $title_typo          = self::prefixed_typography( $settings, 'title_' );
                $title_color         = self::css_hex_color( $title_typo['color'] ?? '' );
                $title_size          = self::css_font_size( $title_typo['font_size'] ?? '' );
                $desc_headline_style = self::decls_to_style( self::typography_common_decls( $title_typo ) );
                if ( '' !== $title_color ) $desc_headline_style .= 'color:' . $title_color . ' !important;';
                if ( '' !== $title_size )  $desc_headline_style .= 'font-size:' . $title_size . ' !important;';

                // Body (content) typography — the base (unprefixed) keys, so any
                // previously-saved description typography still applies here.
                $desc_color         = self::css_hex_color( $settings['color'] ?? '' );
                $desc_size          = self::css_font_size( $settings['font_size'] ?? '' );
                $desc_content_style = self::decls_to_style( self::typography_common_decls( $settings ) );
                if ( '' !== $desc_color ) $desc_content_style .= 'color:' . $desc_color . ' !important;';
                if ( '' !== $desc_size )  $desc_content_style .= 'font-size:' . $desc_size . ' !important;';
                ?>
                <div class="bp-campaign-description"
                     style="text-align:<?php echo esc_attr( $desc_align ); ?>; <?php echo esc_attr( $desc_wrap ); ?>">
                    <?php if ( $desc_headline ) : ?>
                        <h3 class="bp-campaign-description-headline"<?php echo '' !== $desc_headline_style ? ' style="' . esc_attr( $desc_headline_style ) . '"' : ''; ?>><?php echo esc_html( $desc_headline ); ?></h3>
                    <?php endif; ?>
                    <?php if ( $desc_content ) : ?>
                        <div class="bp-campaign-description-content"<?php echo '' !== $desc_content_style ? ' style="' . esc_attr( $desc_content_style ) . '"' : ''; ?>><?php echo wp_kses_post( self::scale_inline_font_sizes( $desc_content ) ); ?></div>
                    <?php endif; ?>
                </div>
                <?php
                break;

            case 'photo':
                $src_id        = isset( $settings['src_id'] ) ? (int) $settings['src_id'] : 0;
                $size          = ! empty( $settings['size'] ) ? $settings['size'] : 'full';
                $allowed_sizes = [ 'thumbnail', 'medium', 'medium_large', 'large', 'full' ];
                if ( ! in_array( $size, $allowed_sizes, true ) ) {
                    $size = 'full';
                }

                // A photo an old prebuilt template hotlinked from Unsplash renders from the shipped copy.
                if ( ! empty( $settings['src'] ) && is_string( $settings['src'] ) ) {
                    $settings['src'] = TemplateManager::local_photo_url( $settings['src'] );
                }

                // Fallback: resolve attachment ID from URL for elements without a stored src_id.
                if ( $src_id === 0 && ! empty( $settings['src'] ) ) {
                    $src_id = (int) attachment_url_to_postid( $settings['src'] );
                }

                $src = '';
                if ( $src_id > 0 ) {
                    $img_data = wp_get_attachment_image_src( $src_id, $size );
                    $src      = $img_data ? $img_data[0] : '';
                }
                if ( ! $src ) {
                    $src = ! empty( $settings['src'] ) ? $settings['src'] : get_the_post_thumbnail_url( $campaign_id, $size );
                }
                $alt_text = ! empty( $settings['alt'] ) ? $settings['alt'] : $post->post_title;
                $ph_width = self::resolve_element_width( $settings );
                $ph_align = in_array( $settings['align'] ?? '', [ 'left', 'center', 'right' ], true ) ? $settings['align'] : 'center';

                if ( $src ) :
                    $img_style = 'width:auto;max-width:' . $ph_width . '%;height:auto;display:block;border-radius:4px;';
                    if ( 'center' === $ph_align ) $img_style .= 'margin:0 auto;';
                    elseif ( 'right' === $ph_align ) $img_style .= 'margin-left:auto;';
                    ?>
                    <div class="bp-campaign-photo">
                        <img src="<?php echo esc_url( $src ); ?>"
                             alt="<?php echo esc_attr( $alt_text ); ?>"
                             class="bp-campaign-image"
                             style="<?php echo esc_attr( $img_style ); ?>" />
                    </div>
                    <?php
                else : ?>
                    <div class="bp-campaign-photo-placeholder">
                        <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="#bbb">
                            <path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/>
                        </svg>
                    </div>
                <?php endif;
                break;

            case 'progress_bar':
                // The goal is money, donors or donations (CampaignGoal); `$raised` and `$goal`
                // are in that unit, so one calculation serves all three.
                $raised        = CampaignGoal::reached( $meta, $stats );
                $goal          = CampaignGoal::target( $meta );
                $count_goal    = CampaignGoal::is_count( $meta );
                $currency      = self::stats_currency( $stats, $meta );
                // Measured here, against the goal this meta holds, like the summary's tile.
                // The cached `$stats['progress']` was measured against the goal the stats were
                // cached with: after a goal change the bar kept the old percentage beside the
                // new goal text for as long as the cache lived. Stats that carry only a
                // percentage (no count or total to measure from) keep it.
                $progress      = self::progress_from( $meta, $stats );
                $primary       = $meta['bpc_color_primary'] ?: '#6b63f6';
                $headline      = ! empty( $settings['headline'] ) ? $settings['headline'] : '';
                $show_donated  = isset( $settings['show_donated'] ) ? (bool) $settings['show_donated'] : true;
                $show_goal     = isset( $settings['show_goal'] ) ? (bool) $settings['show_goal'] : true;
                $round_amounts = (bool) ( $settings['round_amounts'] ?? false );
                // isset(), not ! empty(): a cleared label is an instruction ("print
                // the figure with no prefix"), not a request for the default back.
                // A key that was never set (or that the AI validator dropped) still
                // falls back to the default.
                $donate_label  = isset( $settings['donate_label'] ) ? (string) $settings['donate_label'] : __( 'Donated:', 'better-payment' );
                $goal_label    = isset( $settings['goal_label'] ) ? (string) $settings['goal_label'] : __( 'Goal:', 'better-payment' );
                // No goal means there is nothing to measure progress against: no
                // "Goal: $0" and no "Donated: 0%" — the figures are omitted, not zeroed.
                $has_goal      = $goal > 0;
                $show_donated  = $show_donated && $has_goal;
                $show_goal     = $show_goal && $has_goal;
                $width         = self::resolve_element_width( $settings );
                $align         = in_array( $settings['align'] ?? '', [ 'left', 'center', 'right' ], true ) ? $settings['align'] : 'left';
                $currency_sym  = self::currency_symbol( $currency );

                // Align the block itself within its column via auto margins — the
                // same width/margin pattern every other element uses. (A bare
                // `justify-content` did nothing here: `.bp-campaign-progress` is
                // not a flex container, so center/right never took effect.)
                $wrap_style = 'width:' . $width . '%;';
                if ( 'center' === $align ) {
                    $wrap_style .= 'margin:0 auto;';
                } elseif ( 'right' === $align ) {
                    $wrap_style .= 'margin-left:auto;';
                }

                // Progress label: ceiling (rounded up integer) when round_amounts, else 1 decimal place.
                if ( $round_amounts ) {
                    $display_progress = (int) ceil( $goal > 0 ? min( 100, ( $raised / $goal ) * 100 ) : 0 );
                    $goal_fmt         = number_format( (int) ceil( $goal ) );
                } else {
                    $display_progress = $progress; // 1 decimal float from CampaignStats
                    $goal_fmt         = Money::format( $goal );
                }

                // A count goal is not money: "Goal: 500 donors", never "Goal: €500".
                $goal_text = $count_goal ? CampaignGoal::count_text( $meta ) : Money::prefix( $currency_sym ) . $goal_fmt;

                // The figure reached, for a listener that prints it (the bar itself prints only
                // the percentage). The same rule: "12 donors", never "€12".
                $raised_fmt  = $round_amounts ? number_format( (int) ceil( $raised ) ) : Money::format( $raised );
                $raised_text = $count_goal ? CampaignGoal::reached_text( $meta, $stats ) : Money::prefix( $currency_sym ) . $raised_fmt;

                // Extension seam for another progress style (Pro's thermometer). The
                // listener gets every figure already resolved by the rules above —
                // no goal, cleared labels, rounding — and MUST return escaped HTML,
                // or null to keep the bar. Nothing answers on a free install.
                //
                // `raised` and `goal` are in the unit of `goal_type` (money, or a count
                // of donors or donations), so `currency_sym` belongs to them only for
                // an amount goal. A listener that prints a figure prints `goal_text` /
                // `raised_text`, which are already right for every type.
                $custom_progress = apply_filters(
                    'better_payment/campaign/render_progress_bar',
                    null,
                    [
                        'element'     => $element,
                        'settings'    => $settings,
                        'campaign_id' => $campaign_id,
                        'post'        => $post,
                        'meta'        => $meta,
                        'stats'       => $stats,
                        'is_preview'  => $is_preview,
                        'data'        => [
                            'raised'           => $raised,
                            'raised_fmt'       => $raised_fmt,
                            'raised_text'      => $raised_text,
                            'goal'             => $goal,
                            'goal_fmt'         => $goal_fmt,
                            'goal_text'        => $goal_text,
                            'goal_type'        => CampaignGoal::type( $meta ),
                            'has_goal'         => $has_goal,
                            'progress'         => $progress,
                            'display_progress' => $display_progress,
                            'currency'         => $currency,
                            'currency_sym'     => $currency_sym,
                            'primary'          => $primary,
                            'headline'         => $headline,
                            'show_donated'     => $show_donated,
                            'show_goal'        => $show_goal,
                            'donate_label'     => $donate_label,
                            'goal_label'       => $goal_label,
                            'wrap_style'       => $wrap_style,
                            'state'            => CampaignLifecycle::state_from( $meta, $raised ),
                        ],
                    ]
                );
                if ( is_string( $custom_progress ) ) {
                    echo $custom_progress; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the listener's escaped markup.
                    break;
                }

                ?>
                <div class="bp-campaign-progress"
                     style="<?php echo esc_attr( $wrap_style ); ?>">
                    <?php if ( $headline ) : ?>
                        <h3 class="bp-progress-headline"><?php echo esc_html( $headline ); ?></h3>
                    <?php endif; ?>
                    <?php
                    // `--bp-progress-color` repeats the fill colour as a custom
                    // property, so a theme can build a gradient or a glow from the
                    // author's colour (the inline background-color stays, and with
                    // it every existing theme's rendering). The progressbar role
                    // is printed only with a goal: without one there is no
                    // progress to report, and "0%" would be a false statement.
                    ?>
                    <?php
                    // `data-bp-paints`: the track is a visible shape with no text, so
                    // renders_nothing_visible() must not read a bar without labels or
                    // a headline (no goal, or both figures switched off) as empty.
                    // It did, and the progress bar vanished from the live page and
                    // showed as a blank box in the builder.
                    ?>
                    <div class="bp-progress-bar-wrap" data-bp-paints<?php if ( $has_goal ) : ?>
                         role="progressbar"
                         aria-valuemin="0"
                         aria-valuemax="100"
                         aria-valuenow="<?php echo esc_attr( (string) $progress ); ?>"
                         aria-label="<?php echo esc_attr( '' !== $headline ? $headline : __( 'Fundraising progress', 'better-payment' ) ); ?>"<?php endif; ?>>
                        <div class="bp-progress-bar"
                             style="width:<?php echo esc_attr( (string) $progress ); ?>%;
                                    background-color:<?php echo esc_attr( $primary ); ?>;
                                    --bp-progress-color:<?php echo esc_attr( $primary ); ?>;"></div>
                    </div>
                    <?php if ( $show_donated || $show_goal ) : ?>
                        <div class="bp-progress-labels">
                            <?php if ( $show_donated ) : ?>
                                <span class="bp-progress-donated">
                                    <?php echo esc_html( trim( $donate_label . ' ' . $display_progress . '%' ) ); ?>
                                </span>
                            <?php endif; ?>
                            <?php if ( $show_goal ) : ?>
                                <span class="bp-progress-goal">
                                    <?php echo esc_html( trim( $goal_label . ' ' . $goal_text ) ); ?>
                                </span>
                            <?php endif; ?>
                        </div>
                    <?php endif; ?>
                </div>
                <?php
                break;

            case 'campaign_summary':
                $headline      = ! empty( $settings['headline'] ) ? $settings['headline'] : '';
                $show_raised   = (bool) ( $settings['show_raised']  ?? true );
                $show_donors   = (bool) ( $settings['show_donors']  ?? true );
                $show_percent  = (bool) ( $settings['show_percent'] ?? true );
                $show_days     = (bool) ( $settings['show_days']    ?? true );
                $sm_width      = self::resolve_element_width( $settings );
                $sm_align      = in_array( $settings['align'] ?? '', [ 'left', 'center', 'right' ], true ) ? $settings['align'] : 'left';
                // Towards the campaign's goal, whatever it counts (CampaignGoal).
                $goal          = CampaignGoal::target( $meta );
                $percent       = CampaignGoal::progress( $meta, $stats );
                // A figure the campaign cannot support is omitted, never shown as 0:
                // no goal → no percentage; no end date → no "Days Left" (it used to
                // read "0 Days Left", i.e. tell every visitor the appeal was over).
                $show_percent  = $show_percent && $goal > 0;
                // A campaign that stopped taking donations has no days left to count.
                $show_days     = $show_days && isset( $stats['days_remaining'] )
                    && CampaignLifecycle::ACCEPTING === CampaignLifecycle::state_from( $meta, CampaignGoal::reached( $meta, $stats ) );
                $sm_currency     = self::stats_currency( $stats, $meta );
                $sm_currency_sym = self::currency_symbol( $sm_currency );

                $wrap_style = 'width:' . $sm_width . '%;';
                if ( 'center' === $sm_align ) $wrap_style .= 'margin:0 auto;';
                elseif ( 'right' === $sm_align ) $wrap_style .= 'margin-left:auto;';
                ?>
                <div class="bp-campaign-summary-wrap" style="<?php echo esc_attr( $wrap_style ); ?>">
                    <?php if ( $headline ) : ?>
                        <h3 class="bp-summary-headline"><?php echo esc_html( $headline ); ?></h3>
                    <?php endif; ?>
                    <div class="bp-campaign-summary">
                        <?php if ( $show_raised ) : ?>
                            <div class="bp-summary-item bp-summary-item--raised">
                                <strong><?php echo esc_html( Money::with_symbol( $sm_currency_sym, $stats['total_raised'] ) ); ?></strong>
                                <?php
                                // Money raised in another currency (the site currency was changed
                                // after donations came in) is listed beside it, never added to it.
                                $sm_others = CampaignStats::other_currencies( $stats );
                                if ( $sm_others ) :
                                    ?>
                                    <small class="bp-summary-other-currencies"><?php echo esc_html( '+ ' . Money::list_by_currency( $sm_others ) ); ?></small>
                                <?php endif; ?>
                                <span><?php esc_html_e( 'Raised', 'better-payment' ); ?></span>
                            </div>
                        <?php endif; ?>
                        <?php if ( $show_donors ) : ?>
                            <div class="bp-summary-item bp-summary-item--donors">
                                <strong><?php echo esc_html( $stats['donor_count'] ); ?></strong>
                                <span><?php echo esc_html( _n( 'Donor', 'Donors', (int) $stats['donor_count'], 'better-payment' ) ); ?></span>
                            </div>
                        <?php endif; ?>
                        <?php if ( $show_percent ) : ?>
                            <div class="bp-summary-item bp-summary-item--percent">
                                <strong><?php echo esc_html( (string) $percent ); ?>%</strong>
                                <?php // "Funded", not "Raised": the amount tile already says "Raised", and two tiles with one label read as one figure twice. ?>
                                <span><?php echo esc_html( CampaignGoal::percent_label( $meta ) ); ?></span>
                            </div>
                        <?php endif; ?>
                        <?php if ( $show_days ) : ?>
                            <div class="bp-summary-item bp-summary-item--days">
                                <strong><?php echo esc_html( (string) (int) $stats['days_remaining'] ); ?></strong>
                                <span><?php echo esc_html( _n( 'Day Left', 'Days Left', (int) $stats['days_remaining'], 'better-payment' ) ); ?></span>
                            </div>
                        <?php endif; ?>
                    </div>
                </div>
                <?php
                break;

            case 'donation_form':
                // isset(), not ! empty(): an emptied label means "no label", and
                // must not silently come back as "Donate Now". Only a label that was
                // never set falls back — first to the legacy `button_text` key, then
                // to the default. (`button_text` is the pre-rename key; keep reading
                // it so campaigns built before the rename still show their label.)
                if ( isset( $settings['button_label'] ) ) {
                    $button_label = (string) $settings['button_label'];
                } elseif ( isset( $settings['button_text'] ) ) {
                    $button_label = (string) $settings['button_text'];
                } else {
                    $button_label = __( 'Donate Now', 'better-payment' );
                }
                // The colour (`button_color`, else the campaign primary) is printed
                // by ElementStyleCompiler, not inline: an inline `!important` could
                // not be beaten by the Style tab's hover colour.
                $open_new_tab = ! empty( $settings['open_new_tab'] );
                $width        = self::resolve_element_width( $settings );
                $align        = in_array( $settings['align'] ?? '', [ 'left', 'center', 'right' ], true )
                    ? $settings['align'] : 'center';

                // A campaign that has ended or was closed takes no donations (CampaignLifecycle;
                // the payment guard refuses them too). Visitors get the closed message in place
                // of the button. The builder keeps the button, so the element stays editable,
                // and says what visitors see instead.
                $lifecycle           = CampaignLifecycle::state_from( $meta, CampaignGoal::reached( $meta, $stats ) );
                $preview_closed_note = '';
                if ( CampaignLifecycle::ACCEPTING !== $lifecycle ) {
                    $closed_message = CampaignLifecycle::closed_message( $meta, $lifecycle );

                    if ( ! $is_preview ) {
                        $closed_style = 'width:' . $width . '%;' . ( 'center' === $align ? 'margin:0 auto;' : ( 'right' === $align ? 'margin-left:auto;' : '' ) );
                        ?>
                        <div class="bp-campaign-donate-wrap bp-campaign-donate-wrap--closed" style="<?php echo esc_attr( $closed_style ); ?>">
                            <?php $closed_title = CampaignLifecycle::closed_title( $meta, $lifecycle ); ?>
                            <div class="bp-campaign-closed-notice bp-campaign-closed-notice--<?php echo esc_attr( $lifecycle ); ?>" role="status" data-state="<?php echo esc_attr( $lifecycle ); ?>">
                                <span class="bp-campaign-closed-notice__icon" aria-hidden="true"><?php
                                    // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Fixed SVG markup of the plugin's own (CampaignLifecycle::closed_icon()); no setting or request value is in it.
                                    echo CampaignLifecycle::closed_icon( $lifecycle );
                                ?></span>
                                <div class="bp-campaign-closed-notice__body">
                                    <?php if ( '' !== $closed_title ) : ?>
                                        <strong class="bp-campaign-closed-notice__title"><?php echo esc_html( $closed_title ); ?></strong>
                                    <?php endif; ?>
                                    <p class="bp-campaign-closed-notice__text"><?php
                                        // The message is a textarea: its line breaks are the owner's.
                                        echo nl2br( esc_html( $closed_message ) );
                                    ?></p>
                                </div>
                            </div>
                        </div>
                        <?php
                        break;
                    }

                    $preview_closed_note = sprintf(
                        /* translators: 1: why the campaign takes no donations, e.g. "Ended (end date passed)"; 2: the message visitors see. */
                        __( '%1$s — visitors see “%2$s” instead of this button.', 'better-payment' ),
                        CampaignLifecycle::label( $lifecycle ),
                        $closed_message
                    );
                }

                // URL: element setting takes priority; fall back to campaign meta page ID, then '#' default.
                $donate_url = '';
                if ( ! empty( $settings['url'] ) ) {
                    $donate_url = esc_url( $settings['url'] );
                } else {
                    $page_id = absint( $meta['bpc_form_page_id'] ?? 0 );
                    // get_permalink() is false for a deleted/missing page, and
                    // add_query_arg( …, false ) falls back to the CURRENT request
                    // URI — the Donate button then linked the campaign page to itself.
                    $page_link = $page_id ? get_permalink( $page_id ) : false;
                    if ( $page_link ) {
                        $donate_url = esc_url( add_query_arg( 'campaign_id', $campaign_id, $page_link ) );
                    }
                }
                // Default the Payment Form Page URL to '#' so the button renders as a normal link.
                $url_missing = false;
                if ( ! $donate_url ) {
                    $donate_url = '#';
                }

                $donate_button = [
                    'show'       => true,
                    'url'        => $donate_url,
                    'attributes' => $open_new_tab ? [ 'target' => '_blank', 'rel' => 'noopener noreferrer' ] : [],
                ];

                /**
                 * Filters where the Donate Button goes. Pro's popup payment form points
                 * it at the popup (`url` + `attributes`), and hides it (`show` false)
                 * from visitors when the popup cannot take a payment. `attributes`
                 * replaces the link's extra attributes (the new-tab pair by default);
                 * Lite reduces names to `[a-z0-9_:-]`, escapes values, and drops event
                 * handlers (`on*`) and the attributes it prints itself (`href`,
                 * `class`, `style`). `$is_preview` is the flag `after_columns` gets,
                 * so a listener can tell whether its popup will be printed.
                 *
                 * @param array  $donate_button { show: bool, url: string, attributes: array<string, string> }
                 * @param int    $campaign_id   Campaign id.
                 * @param array  $meta          Campaign meta.
                 * @param array  $settings      The element's settings.
                 * @param bool   $is_preview    Editor preview (builder, REST preview, block editor).
                 *
                 * @var mixed $filtered_button A listener may return anything; checked below.
                 */
                $filtered_button = apply_filters( 'better_payment/campaign/donate_button', $donate_button, $campaign_id, $meta, $settings, $is_preview );
                if ( is_array( $filtered_button ) ) {
                    $donate_button = array_merge( $donate_button, $filtered_button );
                }

                if ( empty( $donate_button['show'] ) ) {
                    break;
                }

                $donate_url = is_string( $donate_button['url'] ) && '' !== $donate_button['url'] ? $donate_button['url'] : '#';
                $donate_attributes = '';
                foreach ( (array) $donate_button['attributes'] as $attr_name => $attr_value ) {
                    $attr_name = strtolower( (string) preg_replace( '/[^a-z0-9_:-]/i', '', (string) $attr_name ) );
                    if ( ! self::is_allowed_donate_attribute( $attr_name ) || ! is_scalar( $attr_value ) ) {
                        continue;
                    }
                    $donate_attributes .= ' ' . $attr_name . '="' . esc_attr( (string) $attr_value ) . '"';
                }

                if ( $donate_url ) :
                    $min_amount     = isset( $meta['bpc_minimum_amount'] ) && $meta['bpc_minimum_amount'] !== ''
                        ? (float) $meta['bpc_minimum_amount']
                        : 0;
                    $currency       = self::meta_currency( $meta );
                    $currency_symbol = self::currency_symbol( $currency );

                    $wrap_style = 'width:' . $width . '%;';
                    if ( 'center' === $align ) {
                        $wrap_style .= 'margin:0 auto;';
                    } elseif ( 'right' === $align ) {
                        $wrap_style .= 'margin-left:auto;';
                    }

                    $btn_class = 'bp-donate_btn' . ( $url_missing ? ' bp-donate_btn--no-url' : '' );
                    ?>
                    <div class="bp-campaign-donate-wrap">
                        <?php if ( '' !== $preview_closed_note ) : ?>
                            <p class="bp-campaign-closed-preview-note" style="margin:0 0 8px;padding:8px 12px;border:1px dashed #d97706;border-radius:6px;background:#fffbeb;color:#92400e;font-size:13px;line-height:1.4;"><?php echo esc_html( $preview_closed_note ); ?></p>
                        <?php endif; ?>
                        <?php if ( $min_amount > 0 ) : ?>
                            <p class="bp-min-donation-notice" data-min="<?php echo esc_attr( $min_amount ); ?>">
                                <?php
                                printf(
                                    /* translators: %s: formatted minimum amount with currency symbol */
                                    esc_html__( 'The minimum donation for this campaign is %s.', 'better-payment' ),
                                    esc_html( Money::with_symbol( $currency_symbol, $min_amount ) )
                                );
                                ?>
                            </p>
                        <?php endif; ?>
                        <div class="bp-campaign-donate-btn" style="<?php echo esc_attr( $wrap_style ); ?>">
                            <a href="<?php echo $url_missing ? '#' : esc_url( $donate_url ); ?>"
                               class="<?php echo esc_attr( $btn_class ); ?>"
                               <?php if ( $url_missing ) : ?>
                               aria-disabled="true"
                               title="<?php esc_attr_e( 'Payment page not configured', 'better-payment' ); ?>"
                               <?php else : ?>
                               <?php echo $donate_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- names filtered, values esc_attr() above. ?>
                               <?php endif; ?>
                            >
                                <?php echo esc_html( $button_label ); ?>
                            </a>
                        </div>
                    </div>
                    <?php
                endif;
                break;

            case 'organizer':
                $creator_user_id = ! empty( $settings['creator_user_id'] )
                    ? (int) $settings['creator_user_id']
                    : (int) $post->post_author;
                // isset(), not ! empty(): an emptied role stays empty (emptied means empty).
                $role_title  = isset( $settings['role_title'] ) ? (string) $settings['role_title'] : __( 'Organizer', 'better-payment' );
                $description = ! empty( $settings['description'] ) ? $settings['description'] : '';
                $width       = self::resolve_element_width( $settings );
                $align       = in_array( $settings['align'] ?? '', [ 'left', 'center', 'right' ], true )
                    ? $settings['align'] : 'left';

                $creator = get_user_by( 'ID', $creator_user_id );
                if ( ! $creator ) break;

                $wrap_style = 'width:' . $width . '%;';
                if ( 'center' === $align ) {
                    $wrap_style .= 'margin:0 auto;';
                } elseif ( 'right' === $align ) {
                    $wrap_style .= 'margin-left:auto;';
                }
                ?>
                <div class="bp-campaign-organizer" style="<?php echo esc_attr( $wrap_style ); ?>">
                    <div class="bp-organizer-avatar">
                        <?php echo get_avatar( $creator->user_email, 48 ); ?>
                    </div>
                    <div class="bp-organizer-info">
                        <span class="bp-organizer-name"><?php echo esc_html( $creator->display_name ); ?></span>
                        <?php if ( '' !== $role_title ) : ?>
                            <span class="bp-organizer-role"><?php echo esc_html( $role_title ); ?></span>
                        <?php endif; ?>
                        <?php if ( $description ) : ?>
                            <div class="bp-organizer-description"><?php echo wp_kses_post( self::scale_inline_font_sizes( $description ) ); ?></div>
                        <?php endif; ?>
                    </div>
                </div>
                <?php
                break;

            case 'donate_amount':
                // Nothing to pick on a campaign that takes no donations: the Donate Button's
                // slot carries the closed message. Kept in the builder so it stays editable.
                if ( ! $is_preview && CampaignLifecycle::ACCEPTING !== CampaignLifecycle::state_from( $meta, CampaignGoal::reached( $meta, $stats ) ) ) {
                    break;
                }
                $amounts_meta    = $meta['bpc_suggested_amounts'] ?? [];
                $allow_custom    = (bool) ( $meta['bpc_allow_custom_amount'] ?? 1 );
                $currency        = self::meta_currency( $meta );
                $currency_symbol = self::currency_symbol( $currency );
                $da_headline     = isset( $settings['headline'] ) ? $settings['headline'] : __( 'Donate Amount', 'better-payment' );
                $da_width        = self::resolve_element_width( $settings );
                $da_align        = in_array( $settings['align'] ?? '', [ 'left', 'center', 'right' ], true ) ? $settings['align'] : 'left';

                // Align the block within its column via auto margins — same
                // width/margin pattern as every other element.
                $da_wrap_style = 'width:' . $da_width . '%;';
                if ( 'center' === $da_align ) {
                    $da_wrap_style .= 'margin:0 auto;';
                } elseif ( 'right' === $da_align ) {
                    $da_wrap_style .= 'margin-left:auto;';
                }

                // Fall back to legacy comma-string or defaults when meta is empty.
                if ( empty( $amounts_meta ) ) {
                    $fallback = ! empty( $settings['preset_amounts'] ) ? $settings['preset_amounts'] : '10,25,50,100';
                    foreach ( array_filter( array_map( 'trim', explode( ',', $fallback ) ) ) as $a ) {
                        $amounts_meta[] = [ 'amount' => $a, 'is_default' => false ];
                    }
                }
                ?>
                <?php
                // The radios carry no `hidden` attribute: style.scss hides them visually
                // (input.bp-option-amount) and keeps them in the tab order. `hidden` is
                // display:none, which took every amount out of keyboard reach and
                // defeated that rule.
                //
                // The radios' ids and group name must be unique on the page. A campaign
                // shown twice (a shortcode and a block, say) used to print the same ones
                // twice: both copies formed one radio group, and every label pointed at
                // the first copy's radios. The first picker keeps the old names.
                $da_group = self::amount_group_key( $campaign_id );

                // The preselected amount is shown in the custom amount field from the
                // first render, not only after the donor clicks a chip: the field used
                // to stay empty until fundraising-campaign.js copied a *changed* chip
                // into it, so a fresh page (and the builder canvas, which runs no
                // script) showed a checked chip beside an empty input. One default
                // only — the first — so the checked chip and the field always agree
                // (several checked radios in one group leave the browser the last).
                $amounts_meta     = array_values( (array) $amounts_meta );
                $da_default_index = self::default_amount_index( $amounts_meta );
                $da_default_value = null === $da_default_index ? '' : self::amount_input_value( $amounts_meta[ $da_default_index ]['amount'] ?? 0 );
                ?>
                <?php
                // Each amount as the picker shows it. `description` is what that amount pays
                // for ("Feeds a family for a week"), printed only while the element's
                // `show_descriptions` is on. A Donate Amount element saved before the setting
                // existed has no such key and stays as it was: descriptions were stored for
                // years without ever being shown, some of them written by the AI and never
                // read by the owner, so they must not appear on a live page by themselves.
                $da_show_desc = ! empty( $settings['show_descriptions'] );
                $da_tiers     = [];
                foreach ( $amounts_meta as $i => $item ) {
                    $da_amt     = floatval( $item['amount'] ?? 0 );
                    $da_tiers[] = [
                        'id'          => isset( $item['id'] ) && is_scalar( $item['id'] ) ? (string) $item['id'] : '',
                        'uid'         => 'bp_camt_' . $da_group . '_' . $i,
                        'amount'      => $da_amt,
                        'label'       => Money::with_symbol( $currency_symbol, $da_amt ),
                        'description' => $da_show_desc && isset( $item['description'] ) && is_scalar( $item['description'] )
                            ? trim( sanitize_text_field( (string) $item['description'] ) )
                            : '',
                        'is_default'  => $i === $da_default_index,
                    ];
                }
                $da_has_desc     = (bool) array_filter( wp_list_pluck( $da_tiers, 'description' ) );
                $da_default_desc = null === $da_default_index ? '' : $da_tiers[ $da_default_index ]['description'];

                /**
                 * Filters the Donate Amount element's list of amounts. `null` (the default)
                 * draws Lite's chips. A string replaces the list — and only the list: the
                 * headline and the custom amount field stay Lite's. Pro's "Cards" style answers.
                 *
                 * The markup MUST keep the picker's contract, which the campaign script, the
                 * payment guard's amounts and Pro's popup read: one
                 * `input[type=radio].bp-option-amount` per amount, named
                 * `option_amount_{group}`, with the amount as its value and `uid` as its id.
                 * It must already be escaped.
                 *
                 * @param string|null $html Null.
                 * @param array       $ctx  `element`, `settings`, `campaign_id`, `meta`, `is_preview`
                 *                          and `data`: `tiers` (id, uid, amount, label, description,
                 *                          is_default), `group`, `currency_symbol`.
                 */
                $da_custom_list = apply_filters(
                    'better_payment/campaign/render_donate_amount',
                    null,
                    [
                        'element'     => $element,
                        'settings'    => $settings,
                        'campaign_id' => $campaign_id,
                        'meta'        => $meta,
                        'is_preview'  => $is_preview,
                        'data'        => [
                            'tiers'           => $da_tiers,
                            'group'           => $da_group,
                            'currency_symbol' => $currency_symbol,
                        ],
                    ]
                );
                $da_custom_list = is_string( $da_custom_list ) && '' !== trim( $da_custom_list ) ? $da_custom_list : null;
                ?>
                <div class="bp-campaign-donate" style="<?php echo esc_attr( $da_wrap_style ); ?>">
                    <?php if ( $da_headline ) : ?>
                        <h3 class="bp-donate-headline"><?php echo esc_html( $da_headline ); ?></h3>
                    <?php endif; ?>
                    <?php if ( null !== $da_custom_list ) : ?>
                        <?php echo $da_custom_list; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the filter's contract: already escaped, like render_element_{type}. ?>
                    <?php else : ?>
                    <div class="bp-donate_amounts">
                        <?php foreach ( $da_tiers as $da_tier ) : ?>
                            <input
                                type="radio"
                                class="bp-option-amount"
                                id="<?php echo esc_attr( $da_tier['uid'] ); ?>"
                                name="option_amount_<?php echo esc_attr( $da_group ); ?>"
                                value="<?php echo esc_attr( $da_tier['amount'] ); ?>"
                                <?php if ( '' !== $da_tier['description'] ) : ?>
                                data-bp-amount-description="<?php echo esc_attr( $da_tier['description'] ); ?>"
                                <?php endif; ?>
                                <?php checked( $da_tier['is_default'] ); ?>
                            />
                            <label for="<?php echo esc_attr( $da_tier['uid'] ); ?>" class="bp-amount-label">
                                <?php echo esc_html( $da_tier['label'] ); ?>
                            </label>
                        <?php endforeach; ?>
                    </div>
                    <?php
                    // What the picked amount pays for. Printed with the default amount's text
                    // (so it is right without JavaScript and on the builder canvas) and kept in
                    // step by the campaign script. Empty, not removed, while the picked amount
                    // has none: the line keeps its height, so the Donate button below does not
                    // move when the donor picks another amount.
                    if ( $da_has_desc ) :
                        ?>
                        <p class="bp-amount-description" aria-live="polite"><?php echo esc_html( $da_default_desc ); ?></p>
                    <?php endif; ?>
                    <?php endif; ?>
                    <?php if ( $allow_custom ) : ?>
                    <div class="other_amount_section">
                        <span class="bp-amount-currency"><?php echo esc_html( $currency_symbol ); ?></span>
                        <input
                            type="number"
                            class="campaign-custom-amount"
                            min="0"
                            step="0.01"
                            value="<?php echo esc_attr( $da_default_value ); ?>"
                            placeholder="<?php esc_attr_e( 'Enter custom amount', 'better-payment' ); ?>"
                        />
                    </div>
                    <?php endif; ?>
                </div>
                <?php
                break;

            case 'social_sharing':
                $sh_headline     = isset( $settings['headline'] ) ? $settings['headline'] : __( 'Share Now', 'better-payment' );
                $sh_open_new_tab = ! empty( $settings['open_new_tab'] );
                $sh_align        = in_array( $settings['align'] ?? '', [ 'left', 'center', 'right' ], true ) ? $settings['align'] : 'left';
                $sh_page_url     = get_permalink( $post );
                $sh_title        = rawurlencode( $post->post_title );
                $sh_target       = $sh_open_new_tab ? 'target="_blank" rel="noopener noreferrer"' : '';
                $sh_justify      = [ 'center' => 'center', 'right' => 'flex-end' ][ $sh_align ] ?? 'flex-start';

                $share_links = [
                    'twitter'   => 'https://twitter.com/intent/tweet?url=' . rawurlencode( $sh_page_url ) . '&text=' . $sh_title,
                    'facebook'  => 'https://www.facebook.com/sharer/sharer.php?u=' . rawurlencode( $sh_page_url ),
                    'linkedin'  => 'https://www.linkedin.com/shareArticle?mini=true&url=' . rawurlencode( $sh_page_url ) . '&title=' . $sh_title,
                    'pinterest' => 'https://pinterest.com/pin/create/button/?url=' . rawurlencode( $sh_page_url ) . '&description=' . $sh_title,
                    'mastodon'  => 'https://mastodonshare.com/?text=' . $sh_title . '&url=' . rawurlencode( $sh_page_url ),
                    'threads'   => 'https://threads.net/intent/post?text=' . $sh_title . '%20' . rawurlencode( $sh_page_url ),
                    'bluesky'   => 'https://bsky.app/intent/compose?text=' . $sh_title . '%20' . rawurlencode( $sh_page_url ),
                ];

                $active_sharing = array_filter( $share_links, function( $url, $key ) use ( $settings ) {
                    return ( $settings[ $key ] ?? true ) !== false;
                }, ARRAY_FILTER_USE_BOTH );

                // Same as social_links above: with every network switched off there
                // is nothing to share, so a lone "Share Now" heading would sit on the
                // page labelling nothing.
                if ( $active_sharing ) :
                ?>
                <div class="bp-social-sharing" style="text-align:<?php echo esc_attr( $sh_align ); ?>;<?php echo esc_attr( self::element_box_style( self::resolve_element_width( $settings ), $sh_align ) ); ?>">
                    <?php if ( $sh_headline ) : ?>
                        <p class="bp-social-headline"><?php echo esc_html( $sh_headline ); ?></p>
                    <?php endif; ?>
                    <div class="bp-social-icons" style="justify-content:<?php echo esc_attr( $sh_justify ); ?>;">
                        <?php foreach ( $active_sharing as $key => $share_url ) : ?>
                            <a href="<?php echo esc_url( $share_url ); ?>"
                               class="bp-social-icon"
                               <?php echo $sh_target; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $sh_target is one of two literal attribute strings set above. ?>
                               title="<?php echo esc_attr( ucfirst( $key ) ); ?>">
                                <?php echo self::social_icon_svg( $key ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- social_icon_svg() returns a static SVG with esc_attr()'d path data. ?>
                            </a>
                        <?php endforeach; ?>
                    </div>
                </div>
                <?php
                endif;
                break;

            case 'social_links':
                $sl_headline     = isset( $settings['headline'] ) ? $settings['headline'] : __( 'Follow Now', 'better-payment' );
                $sl_open_new_tab = ! empty( $settings['open_new_tab'] );
                $sl_align        = in_array( $settings['align'] ?? '', [ 'left', 'center', 'right' ], true ) ? $settings['align'] : 'left';
                $sl_target       = $sl_open_new_tab ? 'target="_blank" rel="noopener noreferrer"' : '';
                $sl_justify      = [ 'center' => 'center', 'right' => 'flex-end' ][ $sl_align ] ?? 'flex-start';

                $all_link_keys  = [ 'twitter', 'facebook', 'linkedin', 'instagram', 'tiktok', 'pinterest', 'youtube', 'threads', 'bluesky', 'mastodon' ];
                $active_links   = [];
                foreach ( $all_link_keys as $key ) {
                    if ( ! empty( $settings[ $key ] ) ) {
                        $active_links[ $key ] = $settings[ $key ];
                    }
                }

                // The links are the widget; the headline only labels them. With no
                // links there is nothing to label, so a lone "Follow Now" heading is
                // a promise the page cannot keep — render nothing instead. (Was
                // `$active_links || $sl_headline`, which kept the heading alive on
                // its own because the headline defaults to a non-empty string.)
                if ( $active_links ) :
                ?>
                <div class="bp-social-links" style="text-align:<?php echo esc_attr( $sl_align ); ?>;<?php echo esc_attr( self::element_box_style( self::resolve_element_width( $settings ), $sl_align ) ); ?>">
                    <?php if ( $sl_headline ) : ?>
                        <p class="bp-social-headline"><?php echo esc_html( $sl_headline ); ?></p>
                    <?php endif; ?>
                    <div class="bp-social-icons" style="justify-content:<?php echo esc_attr( $sl_justify ); ?>;">
                        <?php foreach ( $active_links as $key => $url ) : ?>
                            <a href="<?php echo esc_url( $url ); ?>"
                               class="bp-social-icon"
                               <?php echo $sl_target; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $sl_target is one of two literal attribute strings set above. ?>
                               title="<?php echo esc_attr( ucfirst( $key ) ); ?>">
                                <?php echo self::social_icon_svg( $key ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- social_icon_svg() returns a static SVG with esc_attr()'d path data. ?>
                            </a>
                        <?php endforeach; ?>
                    </div>
                </div>
                <?php
                endif;
                break;

            case 'countdown':
                // Counts down to the campaign's end date — the same last second the lifecycle
                // closes it on (CampaignLifecycle::end_timestamp(), inclusive to 23:59:59).
                $cd_end   = CampaignLifecycle::end_timestamp( is_string( $meta['bpc_end_date'] ?? null ) ? $meta['bpc_end_date'] : '' );
                $cd_now   = (int) current_time( 'timestamp' );
                // The real instant of that last second, in the site's timezone. The seconds
                // left are counted to it, never to the site-local "timestamp" above: across a
                // daylight-saving change the two are an hour apart, and the countdown said
                // "ended" an hour before (or after) the campaign stopped taking donations.
                $cd_end_utc = CampaignLifecycle::end_instant( is_string( $meta['bpc_end_date'] ?? null ) ? $meta['bpc_end_date'] : '' );
                $cd_left    = null !== $cd_end && null !== $cd_end_utc && $cd_end > $cd_now ? max( 0, $cd_end_utc - time() ) : 0;
                $cd_state = CampaignLifecycle::state_from( $meta, CampaignGoal::reached( $meta, $stats ) );

                // Nothing to count down to: no end date, the date has passed, or the campaign
                // stopped taking donations another way. Visitors get no element at all (like
                // the summary's Days Left). The builder says why, in words: a blank placeholder
                // cannot tell "set an end date" from a broken widget.
                if ( null === $cd_end || $cd_left <= 0 || CampaignLifecycle::ACCEPTING !== $cd_state ) {
                    if ( $is_preview ) {
                        $cd_note = null === $cd_end
                            ? __( 'Countdown: set an Ending Date in Settings → Availability. Visitors see nothing here until you do.', 'better-payment' )
                            : __( 'Countdown: this campaign is no longer taking donations, so visitors see nothing here.', 'better-payment' );
                        ?>
                        <p class="bp-campaign-countdown-preview-note" style="margin:0;padding:8px 12px;border:1px dashed #d97706;border-radius:6px;background:#fffbeb;color:#92400e;font-size:13px;line-height:1.4;"><?php echo esc_html( $cd_note ); ?></p>
                        <?php
                    }
                    break;
                }

                $cd_headline     = isset( $settings['headline'] ) ? (string) $settings['headline'] : __( 'Campaign ends in', 'better-payment' );
                $cd_show_seconds = (bool) ( $settings['show_seconds'] ?? true );
                $cd_display      = in_array( $settings['display'] ?? '', [ 'boxes', 'inline' ], true ) ? $settings['display'] : 'boxes';
                $cd_width        = self::resolve_element_width( $settings );
                $cd_align        = in_array( $settings['align'] ?? '', [ 'left', 'center', 'right' ], true ) ? $settings['align'] : 'left';

                $cd_wrap_style = 'width:' . $cd_width . '%;';
                if ( 'center' === $cd_align ) {
                    $cd_wrap_style .= 'margin:0 auto;';
                } elseif ( 'right' === $cd_align ) {
                    $cd_wrap_style .= 'margin-left:auto;';
                }

                $cd_units = [
                    'days'    => [ (int) floor( $cd_left / DAY_IN_SECONDS ), __( 'Days', 'better-payment' ) ],
                    'hours'   => [ (int) floor( ( $cd_left % DAY_IN_SECONDS ) / HOUR_IN_SECONDS ), __( 'Hours', 'better-payment' ) ],
                    'minutes' => [ (int) floor( ( $cd_left % HOUR_IN_SECONDS ) / MINUTE_IN_SECONDS ), __( 'Minutes', 'better-payment' ) ],
                    'seconds' => [ (int) ( $cd_left % MINUTE_IN_SECONDS ), __( 'Seconds', 'better-payment' ) ],
                ];
                if ( ! $cd_show_seconds ) {
                    unset( $cd_units['seconds'] );
                }

                // `$cd_end_utc` is the end as a real (UTC) Unix time, for the script that keeps
                // the figures moving (CampaignLifecycle::end_instant()). The figures printed here
                // are complete on their own: without JavaScript, and in the builder (which strips
                // scripts), they simply stand still.
                ?>
                <div class="bp-campaign-countdown bp-campaign-countdown--<?php echo esc_attr( $cd_display ); ?> bp-campaign-countdown--align-<?php echo esc_attr( $cd_align ); ?>"
                     style="<?php echo esc_attr( $cd_wrap_style ); ?>"
                     role="timer"
                     aria-label="<?php echo esc_attr( '' !== $cd_headline ? $cd_headline : __( 'Time left to donate', 'better-payment' ) ); ?>"
                     data-bp-countdown-end="<?php echo esc_attr( (string) $cd_end_utc ); ?>">
                    <?php if ( '' !== $cd_headline ) : ?>
                        <h3 class="bp-countdown-headline"><?php echo esc_html( $cd_headline ); ?></h3>
                    <?php endif; ?>
                    <div class="bp-countdown-units">
                        <?php foreach ( $cd_units as $cd_unit => $cd_pair ) : ?>
                            <div class="bp-countdown-unit bp-countdown-unit--<?php echo esc_attr( $cd_unit ); ?>">
                                <strong class="bp-countdown-value" data-bp-countdown-unit="<?php echo esc_attr( $cd_unit ); ?>"><?php echo esc_html( 'days' === $cd_unit ? (string) $cd_pair[0] : sprintf( '%02d', $cd_pair[0] ) ); ?></strong>
                                <span class="bp-countdown-label"><?php echo esc_html( $cd_pair[1] ); ?></span>
                            </div>
                        <?php endforeach; ?>
                    </div>
                    <?php // Shown by the script when the count reaches zero while the page is open. ?>
                    <p class="bp-countdown-ended" hidden><?php esc_html_e( 'This campaign has ended.', 'better-payment' ); ?></p>
                </div>
                <?php
                break;

            default:
                // Extensibility seam: element types registered by add-ons (e.g. the
                // Pro plugin, via the `better_payment/campaign_elements` filter) are
                // not handled by any case above. Dispatch a type-specific filter so
                // the add-on can render its own markup. The listener receives the
                // full render context and MUST return already-escaped HTML (same
                // contract as the built-in cases, which echo markup directly).
                //
                // With no listener (e.g. Pro deactivated) the filter returns '',
                // so a saved layout containing an unknown type degrades to empty
                // output instead of fataling.
                $ctx = [
                    'element'     => $element,
                    'settings'    => $settings,
                    'campaign_id' => $campaign_id,
                    'post'        => $post,
                    'meta'        => $meta,
                    'stats'       => $stats,
                    'is_preview'  => $is_preview,
                ];
                echo apply_filters( "better_payment/campaign/render_element_{$type}", '', $ctx ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
                break;
        }

        $html = ob_get_clean();

        // An element with nothing to show needs opposite treatment in the two
        // places it renders, and this is the one point every element type passes
        // through — free, Pro, and anything added later — so neither behaviour can
        // be reintroduced by an individual widget.
        //
        // Builder: substitute a placeholder. Without it the element occupies no
        // space, so there is nothing to see, click, drag or delete — and because
        // the `data-bp-element-id` wrapper below is skipped for empty output, the
        // canvas cannot even place a hotspot over it. The author is left with an
        // invisible element they cannot reach.
        //
        // Frontend: render nothing at all. "Renders nothing" is not the same as
        // "is an empty string": an emptied Title still emits an <h2> that occupies
        // a 32px line, and an emptied Donate button a coloured bar with no label.
        // Both are holes in a live campaign page, so they are dropped entirely
        // rather than shipped as blank boxes.
        if ( self::renders_nothing_visible( (string) $html ) ) {
            $html = $is_preview ? self::empty_element_placeholder( $type ) : '';
        }

        if ( ! $html || ! $el_id ) {
            return $html;
        }

        // Classes the author added on the Advanced tab (sanitized, max 10).
        $extra_classes = ElementStyleCompiler::css_classes( is_array( $element['settings'] ?? null ) ? $element['settings'] : [] );
        $wrap_class    = 'bp-element-wrap' . ( '' !== $extra_classes ? ' ' . $extra_classes : '' );

        return '<div class="' . esc_attr( $wrap_class ) . '" data-bp-element-id="' . esc_attr( $el_id ) . '">' . $html . '</div>';
    }

    /**
     * Does this element's markup put nothing on the page a reader could see?
     *
     * Not the same as an empty string. An emptied Title still renders
     * `<h1 class="bp-campaign-title" style="…"></h1>`, and a Social Links block
     * with no URLs still renders its wrapper — both are markup, and both are
     * invisible. Only checking for `''` would leave those elements unreachable on
     * the canvas, which is the bug this whole placeholder exists to prevent.
     *
     * Errs firmly toward "not empty": wrongly blanking an element that HAS
     * content would hide the author's work, which is far worse than missing a
     * placeholder. So anything that can paint pixels without text — an image,
     * an embed, a form control, a chart — counts as content immediately, and only
     * markup with no such node AND no visible text is called empty.
     *
     * @param string $html Rendered element markup.
     * @return bool True when the element would show nothing.
     */
    private static function renders_nothing_visible( string $html ): bool {
        if ( '' === trim( $html ) ) {
            return true;
        }

        // Nodes that show something without needing text content. If any is
        // present the element is showing the author something real.
        $visual = '#<(img|svg|iframe|video|audio|canvas|picture|object|embed|input|select|textarea|progress|meter|hr|table)[\s/>]#i';
        if ( preg_match( $visual, $html ) ) {
            return false;
        }

        // A <div> styled into a visible shape (the progress bar's track) paints
        // without text too. Such markup opts in with `data-bp-paints`, since no
        // tag name can say it.
        if ( preg_match( '#<[a-z][a-z0-9]*\b[^>]*\sdata-bp-paints[\s=/>]#i', $html ) ) {
            return false;
        }

        // Otherwise it is only worth showing if it renders visible text.
        // wp_strip_all_tags() also drops <script>/<style> bodies, so an element
        // whose only output is a style block reads as empty — which it is.
        return '' === trim( wp_strip_all_tags( $html ) );
    }

    /**
     * Builder-only stand-in for an element that currently renders nothing.
     *
     * Deliberately empty: an outline and a minimum height, no icon, label or
     * copy. The element's identity and its settings already live in the panel on
     * the right the moment it is selected, so text in the canvas would repeat
     * what the UI says anyway — and a widget's job is to show the author's
     * content, not ours. All this needs to do is give the element enough of a
     * body to be seen, clicked, dragged and deleted.
     *
     * Styles are inline rather than classed: this renders in two different
     * preview documents (the builder canvas and the template picker) and only one
     * of them ships a <style> block, so a self-contained placeholder cannot be
     * broken by rendering in the wrong one.
     *
     * @param string $type Element type slug, exposed as a data attribute for
     *                     debugging and E2E selectors — never shown to the user.
     * @return string Placeholder HTML.
     */
    private static function empty_element_placeholder( string $type ): string {
        $box = 'min-height:64px;border:1px dashed #c7cede;border-radius:8px;background:#fbfcfe;';

        return '<div class="bp-element-empty" style="' . esc_attr( $box ) . '"'
            . ' data-bp-empty-type="' . esc_attr( $type ) . '"></div>';
    }

    /**
     * Normalize raw stored layout to the column schema.
     * Handles both old flat-array format and new column format.
     *
     * @param mixed $raw Value from MetaBox::get_all()['bpc_fields_layout'].
     * @return array Normalized layout with 'layout' and 'columns' keys.
     */
    public static function normalize_layout( $raw ): array {
        if ( is_array( $raw ) && isset( $raw['columns'] ) ) {
            return $raw;
        }

        // Legacy flat format: wrap all elements into a single column.
        $elements = is_array( $raw ) ? $raw : [];
        return [
            'layout'  => '1-column',
            'columns' => [
                [
                    'id'       => 'main',
                    'label'    => 'Main Content',
                    'width'    => '100%',
                    'elements' => $elements,
                ],
            ],
        ];
    }

    /**
     * A column's validated CSS width.
     *
     * Stored layouts are user/AI data and may be malformed: a non-string width
     * (int, null, array) must never reach preg_match() — on PHP 8 an array there
     * is a TypeError — and anything that is not a plain percentage renders 100%.
     *
     * @param array $column Column from the stored layout.
     * @return string e.g. '62%'.
     */
    private static function column_width( array $column ): string {
        $raw = $column['width'] ?? '100%';
        if ( ! is_string( $raw ) ) {
            return '100%';
        }
        return preg_match( '/^\d{1,3}(\.\d+)?%$/', $raw ) ? $raw : '100%';
    }

    /**
     * A column's elements, tolerating a malformed stored layout: a missing or
     * non-array `elements` key yields none, and non-array entries are skipped
     * (render_element() is typed `array`).
     *
     * @param array $column Column from the stored layout.
     * @return array[]
     */
    private static function column_elements( array $column ): array {
        $elements = $column['elements'] ?? [];
        if ( ! is_array( $elements ) ) {
            return [];
        }
        return array_values( array_filter( $elements, 'is_array' ) );
    }

    /**
     * The campaign's own CSS class(es) from Settings (`bpc_css_class`), as a
     * leading-space string ready to append to the wrapper's class list.
     *
     * Each whitespace-separated class is sanitized on its own, so a value
     * stored before sanitisation can never break out of the attribute.
     *
     * @param array $meta Campaign meta.
     * @return string '' or ' class-a class-b'.
     */
    private static function css_class_attr( array $meta ): string {
        $raw = isset( $meta['bpc_css_class'] ) && is_string( $meta['bpc_css_class'] ) ? $meta['bpc_css_class'] : '';
        $out = [];
        foreach ( preg_split( '/\s+/', trim( $raw ) ) as $class ) {
            $class = sanitize_html_class( $class );
            if ( '' !== $class ) {
                $out[] = $class;
            }
        }
        return $out ? ' ' . implode( ' ', array_unique( $out ) ) : '';
    }

    private static function social_icon_svg( string $network ): string {
        $paths = [
            'twitter'   => 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z',
            'facebook'  => 'M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z',
            'linkedin'  => 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
            'instagram' => 'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162S8.597 18.163 12 18.163s6.162-2.759 6.162-6.162S15.403 5.838 12 5.838zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z',
            'tiktok'    => 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z',
            'pinterest' => 'M12 0C5.373 0 0 5.372 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 01.083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.632-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0z',
            'youtube'   => 'M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
            'threads'   => 'M12.186 24h-.007c-3.581-.024-6.334-1.205-8.184-3.509C2.35 18.44 1.5 15.586 1.472 12.01v-.017c.028-3.579.879-6.43 2.525-8.482C5.845 1.205 8.6.024 12.18 0h.014c2.746.02 5.043.725 6.826 2.098 1.677 1.29 2.858 3.13 3.509 5.467l-2.04.569c-1.104-3.96-3.898-5.984-8.304-6.015-2.91.022-5.11.936-6.54 2.717C4.307 6.504 3.616 8.914 3.589 12c.027 3.086.718 5.496 2.057 7.164 1.43 1.783 3.631 2.698 6.54 2.717 2.623-.02 4.358-.631 5.8-2.045 1.647-1.613 1.618-3.593 1.09-4.798-.31-.71-.873-1.3-1.634-1.75-.192 1.352-.622 2.446-1.284 3.272-.886 1.102-2.14 1.704-3.73 1.79-1.202.065-2.361-.218-3.259-.801-1.063-.689-1.685-1.74-1.752-2.964-.065-1.19.408-2.285 1.33-3.082.88-.76 2.119-1.207 3.583-1.291a13.853 13.853 0 013.271.165c-.07-.75-.273-1.318-.614-1.716-.434-.507-1.119-.768-2.036-.777h-.045c-.67 0-1.938.181-2.669 1.4l-1.812-.755c.97-1.868 2.836-2.677 4.484-2.677h.06c3.233.03 5.164 2.01 5.34 5.49.208 3.394-1.112 5.49-3.317 6.548-.384.186-.785.34-1.197.461C16.418 23.61 14.397 24 12.186 24z',
            'bluesky'   => 'M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.912.58-7.387 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.05 9.271 7.733 4.308 4.267-4.308 1.172-6.498-2.74-7.078a8.741 8.741 0 01-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.828.624-5.79.624-6.478 0-.69-.139-1.861-.902-2.204-.659-.299-1.664-.62-4.3 1.24C16.046 4.748 13.087 8.687 12 10.8z',
            'mastodon'  => 'M23.268 5.313c-.35-2.578-2.617-4.61-5.304-5.004C17.51.242 15.792 0 11.813 0h-.03c-3.98 0-4.835.242-5.288.309C3.882.692 1.496 2.518.917 5.127.64 6.412.61 7.837.661 9.143c.074 1.874.088 3.745.26 5.611.118 1.24.325 2.47.62 3.68.55 2.237 2.777 4.098 4.96 4.857 2.336.792 4.849.923 7.256.38.265-.061.527-.132.786-.213.585-.184 1.27-.39 1.774-.753a.057.057 0 00.023-.043v-1.809a.052.052 0 00-.066-.051c-1.517.363-3.072.546-4.632.546-2.685 0-3.463-1.284-3.674-1.818a5.593 5.593 0 01-.319-1.433.053.053 0 01.066-.054c1.517.363 3.072.546 4.632.546.376 0 .75 0 1.124-.01 1.554-.043 3.19-.167 4.72-.498.038-.009.075-.015.11-.024 2.435-.464 4.753-1.92 4.989-5.604.005-.109.033-1.25.033-1.36 0-.43.138-3.032-.019-4.643zm-3.22 9.214h-2.058V9.47c0-1.063-.447-1.601-1.35-1.601-1 0-1.5.647-1.5 1.923v2.786h-2.048V9.792c0-1.276-.5-1.923-1.5-1.923-.903 0-1.35.538-1.35 1.601v5.04H7.884V9.32c0-1.062.27-1.907.81-2.534.558-.627 1.287-.948 2.192-.948 1.047 0 1.84.402 2.363 1.206l.509.855.51-.855c.523-.804 1.316-1.206 2.363-1.206.904 0 1.633.32 2.192.948.54.627.925 1.472.925 2.534v5.19z',
        ];
        if ( ! isset( $paths[ $network ] ) ) {
            return '';
        }
        return '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="' . esc_attr( $paths[ $network ] ) . '"/></svg>';
    }

    /**
     * Scale up inline px font-sizes in HTML content saved by the rich text editor.
     * Adds 2px to every explicit pixel font-size so the text matches the campaign's
     * base 16px scale (editor default is 14px).
     */
    private static function scale_inline_font_sizes( string $html ): string {
        return preg_replace_callback(
            '/\bfont-size\s*:\s*(\d+(?:\.\d+)?)px/i',
            function ( $m ) {
                return 'font-size: ' . ( (float) $m[1] + 2 ) . 'px';
            },
            $html
        );
    }

    /**
     * Normalize a stored font-size setting into a safe CSS length.
     * Numeric values are treated as pixels. Returns '' when unset/invalid.
     *
     * @param mixed $val
     */
    private static function css_font_size( $val ): string {
        if ( is_string( $val ) ) {
            $val = trim( $val );
        }
        if ( '' === $val || null === $val ) {
            return '';
        }
        if ( is_numeric( $val ) ) {
            return ( (float) $val ) . 'px';
        }
        if ( is_string( $val ) && preg_match( '/^\d+(\.\d+)?(px|em|rem|%)$/', $val ) ) {
            return $val;
        }
        return '';
    }

    /**
     * Validate a stored font-family stack. Allows letters, numbers, spaces,
     * commas, quotes and hyphens only — blocks CSS breakout. Returns '' when
     * unset/invalid.
     *
     * @param mixed $val
     */
    private static function css_font_family( $val ): string {
        $val = is_string( $val ) ? trim( $val ) : '';
        if ( '' === $val ) {
            return '';
        }
        return preg_match( "/^[A-Za-z0-9 ,'\"_-]+$/", $val ) ? $val : '';
    }

    /**
     * Validate a stored font-style value. Returns '' when unset/invalid.
     *
     * @param mixed $val
     */
    private static function css_font_style( $val ): string {
        $val = is_string( $val ) ? strtolower( trim( $val ) ) : '';
        return in_array( $val, [ 'normal', 'italic', 'oblique' ], true ) ? $val : '';
    }

    /**
     * Validate a stored hex color. Returns '' when unset/invalid.
     *
     * @param mixed $val
     */
    private static function css_hex_color( $val ): string {
        $val = is_string( $val ) ? trim( $val ) : '';
        return preg_match( '/^#[0-9a-fA-F]{3,8}$/', $val ) ? $val : '';
    }

    /**
     * Normalize a stored CSS length (letter/word spacing, line-height). Numeric
     * values are treated as pixels; a leading minus is allowed. Returns '' when
     * unset/invalid.
     *
     * @param mixed $val
     */
    /**
     * Inline width + alignment declarations for an element narrower than its
     * column: `width:N%;box-sizing:border-box;` plus the auto margin that places
     * the block (center → both sides, right → left side).
     *
     * Returns '' at 100%, so an element whose width was never changed prints the
     * same markup it always did — the Title, Social Sharing and Social Links
     * widgets gained the control later, and their live pages must not move.
     * `box-sizing` keeps a bordered, padded block (Social Sharing / Links) inside
     * the percentage instead of overflowing it.
     *
     * @param int    $width Percentage from resolve_element_width() (10–100).
     * @param string $align left | center | right.
     */
    private static function element_box_style( int $width, string $align ): string {
        if ( $width >= 100 ) {
            return '';
        }

        $style = 'width:' . $width . '%;box-sizing:border-box;';
        if ( 'center' === $align ) {
            $style .= 'margin-left:auto;margin-right:auto;';
        } elseif ( 'right' === $align ) {
            $style .= 'margin-left:auto;';
        }

        return $style;
    }

    /**
     * Resolve an element's percentage width setting.
     *
     * A blank or non-positive width means "use the default" — never 0. Without
     * this guard an empty-string width (e.g. produced by the AI layer) becomes
     * `(int) '' = 0`, collapsing the element to a sliver. Valid values are
     * clamped to 10–100%.
     *
     * @param array $settings
     * @param int   $default
     */
    private static function resolve_element_width( array $settings, int $default = 100 ): int {
        if ( ! isset( $settings['width'] ) || '' === $settings['width'] ) {
            return $default;
        }
        $width = (int) $settings['width'];
        if ( $width <= 0 ) {
            return $default;
        }
        return max( 10, min( 100, $width ) );
    }

    /**
     * Render a line-height value. Unlike other lengths, CSS `line-height` is
     * unitless-capable: a small value (< 4) is a multiplier (e.g. 1.5) and must
     * NOT be emitted as pixels — `line-height: 1.5px` collapses every line on top
     * of the next. Larger values are treated as pixels (the builder's control is
     * labelled "px").
     *
     * @param mixed $val
     */
    private static function css_line_height( $val ): string {
        if ( is_string( $val ) ) {
            $val = trim( $val );
        }
        if ( '' === $val || null === $val ) {
            return '';
        }
        if ( is_numeric( $val ) ) {
            $num = (float) $val;
            if ( $num > 0 && $num < 4 ) {
                return (string) $num; // unitless multiplier
            }
            return $num . 'px';
        }
        if ( is_string( $val ) && preg_match( '/^-?\d+(\.\d+)?(px|em|rem|%)$/', $val ) ) {
            return $val;
        }
        return '';
    }

    private static function css_length( $val ): string {
        if ( is_string( $val ) ) {
            $val = trim( $val );
        }
        if ( '' === $val || null === $val ) {
            return '';
        }
        if ( is_numeric( $val ) ) {
            return ( (float) $val ) . 'px';
        }
        if ( is_string( $val ) && preg_match( '/^-?\d+(\.\d+)?(px|em|rem|%)$/', $val ) ) {
            return $val;
        }
        return '';
    }

    /**
     * Validate a stored font-weight value. Returns '' when unset/invalid.
     *
     * @param mixed $val
     */
    private static function css_font_weight( $val ): string {
        if ( is_int( $val ) ) {
            $val = (string) $val;
        }
        $val     = is_string( $val ) ? strtolower( trim( $val ) ) : '';
        $allowed = [ '100', '200', '300', '400', '500', '600', '700', '800', '900', 'normal', 'bold', 'bolder', 'lighter' ];
        return in_array( $val, $allowed, true ) ? $val : '';
    }

    /**
     * Validate a stored value against an allowlist of CSS keywords.
     *
     * @param mixed         $val
     * @param array<string> $allowed
     */
    private static function css_keyword( $val, array $allowed ): string {
        $val = is_string( $val ) ? strtolower( trim( $val ) ) : '';
        return in_array( $val, $allowed, true ) ? $val : '';
    }

    /**
     * Extract a prefixed typography set (e.g. 'title_font_family') back into the
     * base keys the typography helpers expect ('font_family'). Lets one element
     * carry more than one independent typography set (see the Description widget,
     * which styles its title and body separately) while reusing the same helpers.
     *
     * @param array  $settings Element settings.
     * @param string $prefix   Key prefix to strip (e.g. 'title_').
     * @return array<string, mixed> Base-keyed typography settings.
     */
    private static function prefixed_typography( array $settings, string $prefix ): array {
        $keys = [
            'font_family', 'font_size', 'font_weight', 'text_transform', 'font_style',
            'text_decoration', 'line_height', 'letter_spacing', 'word_spacing', 'color',
        ];
        $out = [];
        foreach ( $keys as $key ) {
            if ( isset( $settings[ $prefix . $key ] ) ) {
                $out[ $key ] = $settings[ $prefix . $key ];
            }
        }
        return $out;
    }

    /**
     * Build the "common" typography CSS declarations (everything except color and
     * font-size, which callers handle per-element) from element settings.
     * Only user-set, valid values are included.
     *
     * @param array $settings
     * @return array<string, string> Map of css-property => value.
     */
    private static function typography_common_decls( array $settings ): array {
        $decls = [];

        $family = self::css_font_family( $settings['font_family'] ?? '' );
        if ( '' !== $family ) {
            $decls['font-family'] = $family;
        }
        $weight = self::css_font_weight( $settings['font_weight'] ?? '' );
        if ( '' !== $weight ) {
            $decls['font-weight'] = $weight;
        }
        $style = self::css_font_style( $settings['font_style'] ?? '' );
        if ( '' !== $style ) {
            $decls['font-style'] = $style;
        }
        $transform = self::css_keyword( $settings['text_transform'] ?? '', [ 'uppercase', 'lowercase', 'capitalize', 'none' ] );
        if ( '' !== $transform ) {
            $decls['text-transform'] = $transform;
        }
        $decoration = self::css_keyword( $settings['text_decoration'] ?? '', [ 'underline', 'overline', 'line-through', 'none' ] );
        if ( '' !== $decoration ) {
            $decls['text-decoration'] = $decoration;
        }
        $line_height = self::css_line_height( $settings['line_height'] ?? '' );
        if ( '' !== $line_height ) {
            $decls['line-height'] = $line_height;
        }
        $letter = self::css_length( $settings['letter_spacing'] ?? '' );
        if ( '' !== $letter ) {
            $decls['letter-spacing'] = $letter;
        }
        $word = self::css_length( $settings['word_spacing'] ?? '' );
        if ( '' !== $word ) {
            $decls['word-spacing'] = $word;
        }

        return $decls;
    }

    /**
     * Flatten a declaration map into an inline-style string. Every declaration is
     * emitted with !important so user overrides win over template stylesheet rules.
     *
     * @param array<string, string> $decls
     */
    private static function decls_to_style( array $decls ): string {
        $out = '';
        foreach ( $decls as $prop => $value ) {
            $out .= $prop . ':' . $value . ' !important;';
        }
        return $out;
    }

    /**
     * Returns the global Better Payment currency code from plugin settings.
     */
    /**
     * Progress towards the goal this meta holds, from the figures these stats carry.
     *
     * `$stats['progress']` is cached with the stats, so it lags a goal change by the cache's
     * lifetime. The figure reached does not depend on the goal, so progress is measured here
     * whenever the stats carry it. Stats that hold only a percentage (a caller's own figures)
     * keep it.
     *
     * @param array $meta  Campaign meta.
     * @param array $stats Campaign stats.
     * @return float 0–100, one decimal.
     */
    private static function progress_from( array $meta, array $stats ): float {
        $reached_key = 'total_raised';
        if ( CampaignGoal::DONORS === CampaignGoal::type( $meta ) ) {
            $reached_key = 'donor_count';
        } elseif ( CampaignGoal::DONATIONS === CampaignGoal::type( $meta ) ) {
            $reached_key = 'donation_count';
        }

        if ( array_key_exists( $reached_key, $stats ) ) {
            return CampaignGoal::progress( $meta, $stats );
        }

        return CampaignGoal::has_goal( $meta ) ? (float) ( $stats['progress'] ?? 0 ) : 0.0;
    }

    /**
     * The currency a campaign's figures are in: the one its stats were summed in.
     *
     * The total, the progress and the "+ other currencies" list all come from the
     * stats, so their symbol must too. Reading the setting instead printed one
     * currency's symbol beside another currency's sum whenever the two disagreed.
     * Stats without a `currency` (a template preview) use the campaign's currency.
     *
     * @param array $stats Campaign stats.
     * @param array $meta  Campaign meta.
     * @return string ISO code.
     */
    private static function stats_currency( array $stats, array $meta = [] ): string {
        $code = isset( $stats['currency'] ) && is_string( $stats['currency'] ) ? trim( $stats['currency'] ) : '';

        return '' !== $code ? $code : self::meta_currency( $meta );
    }

    /**
     * The currency a campaign takes donations in, from the meta being rendered.
     *
     * The meta is the stored meta on a campaign page, and the builder's unsaved state in a
     * preview, so a currency picked in Settings shows before it is saved. A campaign
     * created before 2.5.0 has none and uses the site currency (CampaignCurrency).
     *
     * @param array $meta Campaign meta.
     * @return string ISO code.
     */
    private static function meta_currency( array $meta ): string {
        return CampaignCurrency::resolve( $meta['bpc_currency'] ?? '' );
    }

    private static function currency_symbol( string $code ): string {
        return Money::symbol( $code );
    }

    /**
     * Render a template definition as HTML for the picker iframe preview.
     *
     * @param string $key Template key from TemplateManager.
     * @return string HTML fragment, or empty string if key not found.
     */
    public static function render_template_preview( string $key ): string {
        $templates = TemplateManager::get_all();
        if ( ! isset( $templates[ $key ] ) ) {
            return '';
        }
        $template = $templates[ $key ];
        $columns  = $template['columns'] ?? [];
        $layout   = $template['layout']  ?? '1-column';

        $first_users      = get_users( [ 'fields' => [ 'ID' ], 'number' => 1 ] );
        $first_creator_id = ! empty( $first_users ) ? (int) $first_users[0]->ID : get_current_user_id();

        $fake_post = new \WP_Post( (object) [
            'ID'           => 0,
            'post_title'   => $template['default_title'] ?? $template['label'] ?? 'Campaign Preview',
            'post_content' => '',
            'post_author'  => $first_creator_id,
            'post_type'    => 'bp_campaign',
            'post_status'  => 'publish',
            'post_name'    => $key,
        ] );

        $meta  = self::template_preview_meta( $key, $template );
        $stats = self::template_preview_stats();

        $theme_class = isset( $template['theme_class'] ) ? ' ' . sanitize_html_class( $template['theme_class'] ) : '';

        ob_start();
        ?>
        <div class="bp-campaign bp-campaign--<?php echo esc_attr( $layout ); ?> better-payment<?php echo esc_attr( $theme_class ); ?>">
            <?php echo ElementStyleCompiler::style_tag( $columns, 0, $meta ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- validated per control type; see ElementStyleCompiler::safe_css(). ?>
            <div class="bp-campaign-columns">
                <?php foreach ( $columns as $column ) :
                    $col_style = 'width: ' . esc_attr( $column['width'] ?? '100%' ) . ';';
                    if ( ! empty( $column['style'] ) ) {
                        $col_style .= ' ' . esc_attr( $column['style'] );
                    }
                ?>
                    <div class="bp-campaign-column"
                         style="<?php echo $col_style; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- each part of $col_style is esc_attr()'d where it is built above. ?>">
                        <?php
                        foreach ( self::column_elements( $column ) as $element ) {
                            echo self::render_element( $element, 0, $fake_post, $meta, $stats, true ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- render_element() returns HTML escaped where each element's markup is built.
                        }
                        ?>
                    </div>
                <?php endforeach; ?>
            </div>
        </div>
        <?php
        return ob_get_clean();
    }

    /**
     * Demo meta for a template preview — no campaign exists behind it.
     *
     * Shared by the fragment renderer (render_template_preview) and the full
     * document one (build_template_preview_document) so the two can never show a
     * template with different figures or a different accent colour.
     *
     * @param string $key      Template key.
     * @param array  $template Template definition from TemplateManager.
     * @return array
     */
    private static function template_preview_meta( string $key, array $template ): array {
        return [
            'title'                   => $template['default_title'] ?? $template['label'] ?? 'Campaign Preview',
            'bpc_goal_amount'         => 10000,
            'bpc_color_primary'       => $template['preview_color'] ?? '#6b63f6',
            'bpc_color_background'    => '',
            'bpc_suggested_amounts'   => [],
            'bpc_allow_custom_amount' => true,
            'bpc_minimum_amount'      => '',
            'bpc_form_page_id'        => 0,
            'bpc_status'              => 'active',
            'bpc_close_on_goal'       => 0,
            'bpc_closed_message'      => '',
            'bpc_template_key'        => $key,
            'bpc_css_class'           => '',
        ];
    }

    /**
     * Demo stats for a template preview.
     *
     * A template has no transactions, so the real figures are all zero — which
     * renders an empty progress bar and "$0.00 raised" on every card, i.e. the
     * one state that shows least about the design. These are obviously-illustrative
     * round numbers, never presented as a real campaign's record.
     *
     * @return array
     */
    private static function template_preview_stats(): array {
        return [
            'total_raised'   => 3750,
            'progress'       => 37.5,
            'donor_count'    => 42,
            'days_remaining' => 18,
        ];
    }

    /**
     * Build a full, standalone HTML document for one template — the picker's
     * "Preview" lightbox.
     *
     * This is the whole design, top to bottom, rendered by the same code the
     * frontend uses; the lightbox scrolls it. A static screenshot cannot do that
     * (it is a fixed crop of the top of the page) and drifts from the layout the
     * moment a template is redesigned.
     *
     * Only a template with a layout of its own previews live. A locked Pro card
     * (ProTemplateCatalog, free install only) carries `columns => []`, and Lite
     * ships no copy of Pro's layouts, so it returns '' and the lightbox shows the
     * card's screenshot — the builder does not even request it. With Pro active
     * the same key resolves to Pro's real template and renders like any other.
     * Falling through to `default_layout()` instead would advertise Pro's design
     * as a generic campaign.
     *
     * @param string $key Template key from TemplateManager.
     * @return string Full HTML document, or '' when the key is unknown or has no layout.
     */
    public static function build_template_preview_document( string $key ): string {
        $templates = TemplateManager::get_all();
        if ( empty( $templates[ $key ]['columns'] ) ) {
            return '';
        }

        $template = $templates[ $key ];

        return self::build_preview_document(
            [
                'layout'  => $template['layout'] ?? '1-column',
                'columns' => $template['columns'],
            ],
            self::template_preview_meta( $key, $template ),
            0,
            self::template_preview_stats()
        );
    }

    /**
     * Build a full HTML preview document for the builder's live-preview iframe.
     *
     * Each element is wrapped in a <div data-bp-element-id> so the JS overlay
     * can measure positions and wire up hover/drag interactions. Works for both
     * new unsaved campaigns (campaign_id = 0) and existing ones.
     *
     * @param array $layout_data     Builder layout: { layout, columns }.
     * @param array $meta_input      Campaign meta from the builder store (includes 'title').
     * @param int   $campaign_id     0 for new campaigns; real ID to pull live stats.
     * @param array $stats_override  Demo figures merged over the computed stats, for
     *                               previews that have no campaign behind them at all
     *                               (the template picker). Applied LAST, after the
     *                               goal/end-date recomputations below, so it wins —
     *                               that is the whole point of an override.
     * @return string Full HTML document string.
     */
    public static function build_preview_document(
        array $layout_data,
        array $meta_input,
        int $campaign_id = 0,
        array $stats_override = []
    ): string {
        // ── Post + stats ──────────────────────────────────────────────────────
        $post  = null;
        $stats = null;

        if ( $campaign_id > 0 ) {
            $real = get_post( $campaign_id );
            if ( $real && $real->post_type === 'bp_campaign' ) {
                $post  = $real;
                $stats = CampaignStats::get_stats( $campaign_id );
            }
        }

        if ( ! $post ) {
            $post = new \WP_Post( (object) [
                'ID'           => 0,
                'post_title'   => sanitize_text_field( $meta_input['title'] ?? 'Campaign Preview' ),
                'post_content' => '',
                'post_author'  => get_current_user_id(),
                'post_type'    => 'bp_campaign',
                'post_status'  => 'publish',
                'post_name'    => 'preview',
            ] );
            $stats = [ 'total_raised' => 0, 'progress' => 0, 'donor_count' => 0, 'days_remaining' => null ];
        } else {
            // Always reflect the current editor title, even for saved campaigns.
            $override = sanitize_text_field( $meta_input['title'] ?? '' );
            if ( $override !== '' ) {
                $post->post_title = $override;
            }
        }

        // Override stats fields that depend on unsaved builder meta so the preview
        // reflects the current editor values without requiring a save first.
        // Same rule as the frontend (CampaignStats::days_remaining): the end date
        // is inclusive, and no end date means no countdown at all.
        $preview_end_date        = $meta_input['bpc_end_date'] ?? '';
        $stats['days_remaining'] = CampaignStats::days_remaining( is_string( $preview_end_date ) ? $preview_end_date : '' );

        // The goal as the builder holds it now: money, donors or donations (CampaignGoal).
        // No goal is no progress: clearing the goal in the builder empties the bar at once.
        $stats['progress'] = CampaignGoal::has_goal( $meta_input ) ? CampaignGoal::progress( $meta_input, $stats ) : 0.0;

        if ( ! empty( $stats_override ) ) {
            $stats = array_merge( $stats, $stats_override );
        }

        // ── Meta ─────────────────────────────────────────────────────────────
        $meta_defaults = [
            'bpc_goal_amount'         => 0,
            'bpc_color_primary'       => '#6b63f6',
            'bpc_color_background'    => '',
            'bpc_suggested_amounts'   => [],
            'bpc_allow_custom_amount' => true,
            'bpc_minimum_amount'      => '',
            'bpc_form_page_id'        => 0,
            'bpc_status'              => 'active',
            'bpc_close_on_goal'       => 0,
            'bpc_closed_message'      => '',
            'bpc_template_key'        => '',
            'bpc_css_class'           => '',
        ];

        // Defaults first, then saved meta, then the unsaved builder input — the
        // defaults must never mask a value the campaign actually has saved.
        if ( $campaign_id > 0 ) {
            $meta = array_merge( $meta_defaults, MetaBox::get_all( $campaign_id ), $meta_input );
        } else {
            $meta = array_merge( $meta_defaults, $meta_input );
        }

        // The figures follow the currency picked in Settings before it is saved. Only for a
        // campaign with nothing raised: its totals are all 0, so naming them in the new
        // currency changes no amount (a campaign with donations cannot change currency).
        $preview_currency = self::meta_currency( $meta );
        if ( ( $stats['currency'] ?? '' ) !== $preview_currency
            && 0.0 === (float) ( $stats['total_raised'] ?? 0 )
            && empty( CampaignStats::other_currencies( $stats ) ) ) {
            $stats['currency']           = $preview_currency;
            $stats['raised_by_currency'] = [ $preview_currency => 0.0 ];
        }

        // ── Layout ───────────────────────────────────────────────────────────
        $layout_data = self::normalize_layout( $layout_data );
        $columns     = is_array( $layout_data['columns'] ) ? $layout_data['columns'] : [];
        $layout      = isset( $layout_data['layout'] ) && is_string( $layout_data['layout'] ) ? $layout_data['layout'] : '1-column';

        if ( empty( $columns ) ) {
            $default = self::default_layout();
            $columns = $default['columns'];
            $layout  = $default['layout'];
        }

        // ── Template theme class ──────────────────────────────────────────────
        $template_key  = $meta['bpc_template_key'] ?? '';
        $all_templates = TemplateManager::get_all();
        $theme_class   = ( $template_key && isset( $all_templates[ $template_key ]['theme_class'] ) )
            ? ' ' . sanitize_html_class( $all_templates[ $template_key ]['theme_class'] )
            : '';

        // ── Campaign HTML with element-id wrappers ────────────────────────────
        $color_style = self::generate_color_style( $meta, $campaign_id );
        $extra_class = self::css_class_attr( $meta );

        ob_start();
        ?>
        <div class="bp-campaign bp-campaign--<?php echo esc_attr( $layout ); ?> better-payment<?php echo esc_attr( $theme_class . $extra_class ); ?>"
             data-campaign-id="<?php echo esc_attr( $campaign_id ); ?>">
            <?php echo wp_kses( $color_style, [ 'style' => [] ] ); ?>
            <?php echo ElementStyleCompiler::style_tag( $columns, $campaign_id, $meta ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value is validated per control type and the CSS is refused if it contains '<' (ElementStyleCompiler::safe_css()); wp_kses() would turn a '>' combinator into '&gt;'. ?>
            <input type="hidden" class="better_payment_campaign_id"
                   value="<?php echo esc_attr( $campaign_id ); ?>">
            <input type="hidden" class="better_payment_campaign_currency"
                   value="<?php echo esc_attr( self::meta_currency( $meta ) ); ?>">
            <div class="bp-campaign-columns">
                <?php foreach ( $columns as $column ) :
                    if ( ! is_array( $column ) ) {
                        continue;
                    }
                    $col_elements = self::column_elements( $column );
                    $col_id       = isset( $column['id'] ) && is_scalar( $column['id'] ) ? (string) $column['id'] : '';
                    $col_class    = 'bp-campaign-column' . ( empty( $col_elements ) ? ' bp-col-empty' : '' );
                    $col_style    = 'width: ' . self::column_width( $column ) . ';';
                ?>
                    <div class="<?php echo esc_attr( $col_class ); ?>"
                         data-bp-column-id="<?php echo esc_attr( $col_id ); ?>"
                         style="<?php echo esc_attr( $col_style ); ?>">
                        <?php
                        $locked_types = self::pro_locked_types();
                        foreach ( $col_elements as $element ) :
                            $el_type = isset( $element['type'] ) && is_string( $element['type'] ) ? $element['type'] : '';
                        ?>
                            <div data-bp-element-id="<?php echo esc_attr( isset( $element['id'] ) && is_scalar( $element['id'] ) ? (string) $element['id'] : '' ); ?>"
                                 data-bp-column-id="<?php echo esc_attr( $col_id ); ?>"
                                 class="bp-builder-el-wrap">
                                <?php
                                // Pro elements — either dropped from the palette by a free
                                // user, or left behind by a campaign built while Pro was
                                // active. Either way Pro's renderer is not listening, so
                                // rendering them normally yields nothing: no markup, no
                                // hotspot, an element that cannot be selected or removed.
                                //
                                // Show a mock preview instead so the element is visible,
                                // selectable, and demonstrates what Pro would do with the
                                // upgrade banner shown in the sidebar.
                                //
                                // This is the ONLY call site — the public render path has no
                                // reference to ProElementPreview, and ProElementPreview::render()
                                // re-checks the preview flag itself. Its data is fabricated;
                                // on a live campaign page it would be a lie about who donated.
                                if ( isset( $locked_types[ $el_type ] ) ) {
                                    // Only our own three types have a mock. Any other
                                    // `pro`-flagged element (a third party's, via the
                                    // campaign_elements filter) still needs *something*
                                    // clickable, so it falls back to the generic banner.
                                    $mock = ProElementPreview::render(
                                        $el_type,
                                        isset( $element['settings'] ) && is_array( $element['settings'] ) ? $element['settings'] : [],
                                        true
                                    );

                                    if ( '' === $mock ) {
                                        $mock = self::pro_locked_placeholder( $locked_types[ $el_type ] );
                                    }

                                    echo $mock; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
                                } else {
                                    echo self::render_element( $element, $campaign_id, $post, $meta, $stats, true ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
                                }
                                ?>
                            </div>
                        <?php endforeach; ?>
                    </div>
                <?php endforeach; ?>
            </div>
        </div>
        <?php
        $campaign_html = ob_get_clean();

        // ── Assemble full HTML document ───────────────────────────────────────
        // Mirror exactly what the frontend enqueues (single-bp_campaign.php +
        // Shortcode::enqueue_frontend_styles): both campaign-display CSS and
        // fundraising-campaign CSS are required for pixel-perfect parity.
        $v              = BETTER_PAYMENT_VERSION;
        $display_css    = BETTER_PAYMENT_ASSETS . '/blocks/campaign-display/style.min.css';
        $fundraising_css = BETTER_PAYMENT_ASSETS . '/css/fundraising-campaign.min.css';

        $extra_link = file_exists( BETTER_PAYMENT_ASSETS_PATH . '/css/fundraising-campaign.min.css' )
            // phpcs:ignore WordPress.WP.EnqueuedResources.NonEnqueuedStylesheet -- Standalone preview document built by the plugin; no wp_head to enqueue into.
            ? '<link rel="stylesheet" href="' . esc_url( $fundraising_css ) . '?v=' . $v . '">' . "\n"
            : '';

        // Template theme CSS from an add-on — Pro links its themes through
        // `better_payment/campaign/preview_stylesheets`. A free install links no
        // Pro design. See Campaign\CampaignStyles.
        $theme_links = '';
        $fonts_url   = \Better_Payment\Lite\Campaign\CampaignStyles::fonts_url();
        if ( '' !== $fonts_url ) {
            // phpcs:ignore WordPress.WP.EnqueuedResources.NonEnqueuedStylesheet -- Standalone preview document built by the plugin; no wp_head to enqueue into.
            $theme_links .= '<link rel="stylesheet" href="' . esc_url( add_query_arg( 'ver', \Better_Payment\Lite\Campaign\CampaignStyles::fonts_version(), $fonts_url ) ) . '">' . "\n";
        }
        foreach ( \Better_Payment\Lite\Campaign\CampaignStyles::preview_stylesheets() as $theme_css ) {
            // phpcs:ignore WordPress.WP.EnqueuedResources.NonEnqueuedStylesheet -- Standalone preview document built by the plugin; no wp_head to enqueue into.
            $theme_links .= '<link rel="stylesheet" href="' . esc_url( $theme_css ) . '">' . "\n";
        }

        return '<!DOCTYPE html>' . "\n"
            . '<html>' . "\n"
            . '<head>' . "\n"
            . '<meta charset="utf-8">' . "\n"
            . '<meta name="viewport" content="width=device-width, initial-scale=1">' . "\n"
            . '<base href="' . esc_url( home_url( '/' ) ) . '">' . "\n"
            // phpcs:ignore WordPress.WP.EnqueuedResources.NonEnqueuedStylesheet -- Standalone preview document built by the plugin; no wp_head to enqueue into.
            . '<link rel="stylesheet" href="' . esc_url( $display_css ) . '?v=' . $v . '">' . "\n"
            . $theme_links
            . $extra_link
            . '<style>' . "\n"
            . '*, *::before, *::after { box-sizing: border-box; }' . "\n"
            . 'html, body { margin: 0; padding: 0; background: #fff; }' . "\n"
            // A themed campaign is a rounded, coloured page: give it the same
            // margin on all four sides. At the 1280px the previews render at, the
            // centred 1200px wrapper sits 40px from each side (24 + 16), so 40px
            // top and bottom make the four equal. The top used to be 0, which put
            // the page flush against the top of every preview frame.
            . ( $theme_class ? 'body { padding: 40px 24px; }' . "\n" : '' )
            . '.bp-builder-el-wrap { position: relative; }' . "\n"
            // Empty columns need a minimum height so the overlay ColumnDropZone can
            // measure them and render the dashed drop-zone border at the correct size.
            . '.bp-campaign-column.bp-col-empty { min-height: 160px; }' . "\n"
            . '.bp-campaign-columns[style*="stretch"] .bp-builder-el-wrap {' . "\n"
            . '    height: 100%;' . "\n"
            . '    display: flex;' . "\n"
            . '    flex-direction: column;' . "\n"
            . '}' . "\n"
            // The preview is read-only: no link/button/form control should be
            // clickable (e.g. the Donate Now button must not navigate away).
            // pointer-events:none only blocks pointer interaction — page scrolling
            // still works. This document is preview-only (the live frontend uses
            // render_campaign() directly), so real pages are unaffected.
            . 'a, button, input, select, textarea, [role="button"] {' . "\n"
            . '    pointer-events: none !important;' . "\n"
            . '    cursor: default !important;' . "\n"
            . '}' . "\n"
            // Pro-locked element placeholder (editor preview only).
            . '.bp-pro-locked { position: relative; border: 1px dashed #f0a020; background: #fff8ee; border-radius: 8px; padding: 22px 18px; text-align: center; }' . "\n"
            . '.bp-pro-locked__badge { display: inline-block; font-size: 10px; font-weight: 700; letter-spacing: 0.5px; color: #fff; background: linear-gradient(135deg, #f6a821, #ec6a2b); padding: 3px 8px; border-radius: 20px; margin-bottom: 8px; }' . "\n"
            . '.bp-pro-locked__icon { color: #d9821a; }' . "\n"
            . '.bp-pro-locked__icon .dashicons { width: 26px; height: 26px; font-size: 26px; }' . "\n"
            . '.bp-pro-locked__title { font-size: 15px; font-weight: 700; color: #1a1a2e; margin: 6px 0 4px; }' . "\n"
            . '.bp-pro-locked__text { font-size: 12px; color: #7a6a52; margin: 0; line-height: 1.5; }' . "\n"
            . '</style>' . "\n"
            . '</head>' . "\n"
            . '<body>' . "\n"
            . preg_replace( '/<script\b[^>]*>.*?<\/script>/is', '', $campaign_html ) . "\n"
            . '</body>' . "\n"
            . '</html>';
    }

    /**
     * Per-request memo for pro_locked_types(). A property rather than a
     * function-local static so tests can reset it.
     *
     * @var array<string, array>|null
     */
    private static $pro_locked_types_cache = null;

    /**
     * Element types that are Pro-only AND currently locked (Pro inactive).
     *
     * Returns a map of type => schema (label/icon) for elements that carry the
     * `pro` flag in the filtered registry while `better_payment/pro_enabled` is
     * false. With Pro active the map is empty and nothing is locked. Result is
     * cached per request.
     *
     * @return array<string, array>
     */
    private static function pro_locked_types(): array {
        if ( null !== self::$pro_locked_types_cache ) {
            return self::$pro_locked_types_cache;
        }

        self::$pro_locked_types_cache = [];

        if ( apply_filters( 'better_payment/pro_enabled', false ) ) {
            return self::$pro_locked_types_cache;
        }

        foreach ( ElementRegistry::get_all() as $type => $schema ) {
            if ( ! empty( $schema['pro'] ) ) {
                self::$pro_locked_types_cache[ $type ] = $schema;
            }
        }

        return self::$pro_locked_types_cache;
    }

    /**
     * Generic builder-only "PRO" banner for a locked element that has no mock.
     *
     * Lite's own three Pro elements always get a ProElementPreview mock, so this
     * is reached only by some other `pro`-flagged type — a third party's, added
     * through `better_payment/campaign_elements`, or a future Pro element whose
     * mock has not been written. It is lock chrome, not Pro functionality: it
     * renders a label and an upgrade line, nothing of the element itself. Without
     * it the element's canvas wrapper would be empty and zero-height, so the canvas
     * could place no hotspot and the element could not be selected or deleted.
     * Only build_preview_document() calls it, only while Pro is inactive
     * (pro_locked_types() is empty otherwise). Never emitted on the public frontend.
     *
     * @param array $schema Element schema (label, icon).
     * @return string
     */
    private static function pro_locked_placeholder( array $schema ): string {
        $label = ! empty( $schema['label'] ) ? $schema['label'] : __( 'Pro Element', 'better-payment' );
        $icon  = ! empty( $schema['icon'] ) ? $schema['icon'] : 'lock';

        ob_start();
        ?>
        <div class="bp-pro-locked">
            <span class="bp-pro-locked__badge"><?php esc_html_e( 'PRO', 'better-payment' ); ?></span>
            <div class="bp-pro-locked__icon"><span class="dashicons dashicons-<?php echo esc_attr( $icon ); ?>"></span></div>
            <div class="bp-pro-locked__title"><?php echo esc_html( $label ); ?></div>
            <p class="bp-pro-locked__text">
                <?php
                printf(
                    /* translators: %s: element name, e.g. "Donors Wall". */
                    esc_html__( '%s is a Better Payment Pro element. Activate Pro to display it on your campaign.', 'better-payment' ),
                    esc_html( $label )
                );
                ?>
            </p>
        </div>
        <?php
        return (string) ob_get_clean();
    }

    private static function default_layout(): array {
        return [
            'layout'  => '2-column',
            'columns' => [
                [
                    'id'       => 'main',
                    'label'    => 'Main Content',
                    'width'    => '65%',
                    'elements' => [
                        [ 'id' => 'def_photo',  'type' => 'photo',                'settings' => [] ],
                        [ 'id' => 'def_title',  'type' => 'campaign_title',       'settings' => [] ],
                        [ 'id' => 'def_desc',   'type' => 'campaign_description', 'settings' => [] ],
                    ],
                ],
                [
                    'id'       => 'sidebar',
                    'label'    => 'Sidebar',
                    'width'    => '35%',
                    'elements' => [
                        [ 'id' => 'def_progress', 'type' => 'progress_bar',    'settings' => [] ],
                        [ 'id' => 'def_summary',  'type' => 'campaign_summary', 'settings' => [] ],
                        [ 'id' => 'def_donate',   'type' => 'donation_form',    'settings' => [] ],
                    ],
                ],
            ],
        ];
    }
}
