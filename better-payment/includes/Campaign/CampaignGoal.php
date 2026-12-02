<?php

namespace Better_Payment\Lite\Campaign;

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * What a campaign's goal counts, and how far the campaign is towards it.
 *
 * A goal is one of three things (`_bpc_goal_type`):
 *
 *   - `amount`    — money raised in the campaign's currency (`_bpc_goal_amount`). The default,
 *                   and what every campaign created before this class has: an empty or unknown
 *                   type reads as `amount`, so nothing is migrated.
 *   - `donors`    — unique people who gave (CampaignStats `donor_count`).
 *   - `donations` — approved donations (CampaignStats `donation_count`).
 *
 * The two count goals share one target, `_bpc_goal_count`. The amount and the count are stored
 * apart on purpose: switching the type and back must not turn "500 donors" into "€500".
 *
 * Every reader of "the goal" asks this class — the progress bar, the summary's percentage,
 * CampaignStats (`goal`, `progress`) and CampaignLifecycle's "close when the goal is reached".
 * All of it is pure: it reads the meta and stats it is given and never the database.
 *
 * @since 2.5.2
 */
class CampaignGoal {

    const AMOUNT    = 'amount';
    const DONORS    = 'donors';
    const DONATIONS = 'donations';

    /**
     * The largest count a goal can hold: more than any campaign will aim for, and far inside
     * the integer range on every platform.
     */
    const MAX_COUNT = 1000000000;

    /**
     * The goal types, in the order the builder lists them.
     *
     * @return array<int, string>
     */
    public static function types(): array {
        return [ self::AMOUNT, self::DONORS, self::DONATIONS ];
    }

    /**
     * A stored or submitted goal type as one of the three it can mean.
     *
     * @param mixed $raw Raw value.
     * @return string `amount` for anything that is not a known type.
     */
    public static function sanitize_type( $raw ): string {
        $type = is_string( $raw ) ? strtolower( trim( $raw ) ) : '';

        return in_array( $type, self::types(), true ) ? $type : self::AMOUNT;
    }

    /**
     * A stored or submitted count target: a whole number, never negative.
     *
     * @param mixed $raw Raw value.
     * @return int
     */
    public static function sanitize_count( $raw ): int {
        if ( ! is_numeric( $raw ) ) {
            return 0;
        }

        $count = (float) $raw;
        // Not a number of people: "1e999" is numeric and infinite, and a float beyond the
        // integer range does not survive the cast (it became 0, or a PHP 8.5 warning).
        if ( ! is_finite( $count ) || $count <= 0 ) {
            return 0;
        }

        return (int) min( (float) self::MAX_COUNT, floor( $count ) );
    }

    /**
     * A stored or submitted amount target: money, never negative.
     *
     * The Settings field's `min="0"` is a hint the browser does not enforce on a typed value,
     * and `floatval` kept the sign: a goal of -5 was stored and shown again as -5.
     *
     * @since 2.5.2
     *
     * @param mixed $raw Raw value.
     * @return float 0.0 for anything that is not a positive, finite number.
     */
    public static function sanitize_amount( $raw ): float {
        if ( ! is_numeric( $raw ) ) {
            return 0.0;
        }

        $amount = (float) $raw;

        return is_finite( $amount ) && $amount > 0 ? $amount : 0.0;
    }

    /**
     * The campaign's goal type.
     *
     * @param array $meta Campaign meta as MetaBox::get_all() returns it (no leading underscore).
     * @return string
     */
    public static function type( array $meta ): string {
        return self::sanitize_type( $meta['bpc_goal_type'] ?? '' );
    }

    /**
     * Whether the goal counts people or donations (not money).
     *
     * @param array $meta Campaign meta.
     * @return bool
     */
    public static function is_count( array $meta ): bool {
        return self::AMOUNT !== self::type( $meta );
    }

    /**
     * The target the campaign aims for, in the unit of its type. 0 = no goal.
     *
     * @param array $meta Campaign meta.
     * @return float
     */
    public static function target( array $meta ): float {
        if ( self::is_count( $meta ) ) {
            return (float) self::sanitize_count( $meta['bpc_goal_count'] ?? 0 );
        }

        return self::sanitize_amount( $meta['bpc_goal_amount'] ?? 0 );
    }

    /**
     * Whether the campaign has a goal to measure progress against.
     *
     * @param array $meta Campaign meta.
     * @return bool
     */
    public static function has_goal( array $meta ): bool {
        return self::target( $meta ) > 0;
    }

    /**
     * How far the campaign has come, in the unit of its type.
     *
     * @param array $meta  Campaign meta.
     * @param array $stats CampaignStats::get_stats().
     * @return float Money raised in the campaign's currency, or a count.
     */
    public static function reached( array $meta, array $stats ): float {
        switch ( self::type( $meta ) ) {
            case self::DONORS:
                return (float) ( $stats['donor_count'] ?? 0 );
            case self::DONATIONS:
                return (float) ( $stats['donation_count'] ?? 0 );
            default:
                return (float) ( $stats['total_raised'] ?? 0 );
        }
    }

    /**
     * Progress towards the goal as a percentage: 0–100, one decimal. 0 with no goal.
     *
     * @param array $meta  Campaign meta.
     * @param array $stats CampaignStats::get_stats().
     * @return float
     */
    public static function progress( array $meta, array $stats ): float {
        $target = self::target( $meta );

        if ( $target <= 0 ) {
            return 0.0;
        }

        return (float) min( 100.0, round( ( self::reached( $meta, $stats ) / $target ) * 100, 1 ) );
    }

    /**
     * The target of a count goal as people read it: "500 donors", "1 donation".
     *
     * An amount goal has no text here: it is money, formatted with the campaign's currency by
     * the caller (Support\Money).
     *
     * @param array $meta Campaign meta.
     * @return string '' for an amount goal or with no goal.
     */
    public static function count_text( array $meta ): string {
        if ( ! self::is_count( $meta ) || ! self::has_goal( $meta ) ) {
            return '';
        }

        return self::count_phrase( self::type( $meta ), (int) self::target( $meta ) );
    }

    /**
     * How far a count goal has come, as people read it: "12 donors", "1 donation".
     *
     * The companion of count_text() for the figure reached. A reader that prints the raised
     * figure beside the goal (Pro's thermometer through `render_progress_bar`) asks here, so
     * a count is never printed with a currency symbol.
     *
     * @since 2.5.2
     *
     * @param array $meta  Campaign meta.
     * @param array $stats CampaignStats::get_stats().
     * @return string '' for an amount goal. A count type with no target still has a figure
     *                reached ("12 donors"), as an amount goal with no target still has money raised.
     */
    public static function reached_text( array $meta, array $stats ): string {
        if ( ! self::is_count( $meta ) ) {
            return '';
        }

        return self::count_phrase( self::type( $meta ), max( 0, (int) floor( self::reached( $meta, $stats ) ) ) );
    }

    /**
     * A count with its unit: "500 donors", "1 donation".
     *
     * @param string $type  DONORS or DONATIONS.
     * @param int    $count The count.
     * @return string
     */
    private static function count_phrase( string $type, int $count ): string {
        $number = function_exists( 'number_format_i18n' ) ? number_format_i18n( $count ) : number_format( $count );

        if ( self::DONORS === $type ) {
            /* translators: %s: a number of donors. */
            return sprintf( _n( '%s donor', '%s donors', $count, 'better-payment' ), $number );
        }

        /* translators: %s: a number of donations. */
        return sprintf( _n( '%s donation', '%s donations', $count, 'better-payment' ), $number );
    }

    /**
     * The word under the percentage figure: money is "Funded", a count is "Of Goal".
     *
     * @param array $meta Campaign meta.
     * @return string
     */
    public static function percent_label( array $meta ): string {
        return self::is_count( $meta )
            ? __( 'Of Goal', 'better-payment' )
            : __( 'Funded', 'better-payment' );
    }

    /**
     * The goal fields of a campaign read straight from post meta, for callers that have no
     * MetaBox::get_all() array at hand (CampaignStats).
     *
     * @param int $campaign_id Campaign post id.
     * @return array `bpc_goal_type`, `bpc_goal_amount`, `bpc_goal_count`.
     */
    public static function meta_of( int $campaign_id ): array {
        return [
            'bpc_goal_type'   => self::sanitize_type( get_post_meta( $campaign_id, '_bpc_goal_type', true ) ),
            'bpc_goal_amount' => self::sanitize_amount( get_post_meta( $campaign_id, '_bpc_goal_amount', true ) ),
            'bpc_goal_count'  => self::sanitize_count( get_post_meta( $campaign_id, '_bpc_goal_count', true ) ),
        ];
    }
}
