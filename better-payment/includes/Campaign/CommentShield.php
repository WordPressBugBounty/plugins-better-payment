<?php
/**
 * Keeps comments attached to a campaign out of WordPress's own comment lists.
 *
 * A campaign (`bp_campaign`) does not support comments and its comment status is closed, so
 * this plugin never writes one. An add-on may store comments on a campaign and show them
 * itself. While that add-on is inactive nothing would keep those rows out of the site's
 * comment queries, its comment feeds and core's REST API, where a row also carries a hash of
 * its author's e-mail address.
 *
 * This class holds no feature: it lists nothing, stores nothing and draws nothing. It only
 * refuses. An add-on that guards its own comments switches it off with the filter
 * `better_payment/campaign/comments_guarded`.
 *
 * The rule is the same for every caller, administrators included, so a cached query result
 * can never be right for one user and wrong for the next.
 *
 * @package Better_Payment\Lite\Campaign
 * @since 2.5.3
 */

namespace Better_Payment\Lite\Campaign;

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

class CommentShield {

    const POST_TYPE = 'bp_campaign';

    /**
     * Attach the three guards. Each one reads the filter when it runs.
     */
    public static function register(): void {
        add_filter( 'comments_clauses', [ self::class, 'hide_from_queries' ] );
        add_filter( 'comment_feed_where', [ self::class, 'hide_from_feeds' ] );
        add_filter( 'rest_request_before_callbacks', [ self::class, 'refuse_core_rest' ], 10, 3 );
    }

    /**
     * Whether this class is the one hiding a campaign's comments.
     *
     * Only a strict `true` from the filter says an add-on does it.
     */
    public static function is_on(): bool {
        /**
         * Filters whether an add-on guards the comments stored on campaigns.
         *
         * @since 2.5.3
         *
         * @param bool $guarded Default false: Lite hides every comment of a campaign.
         */
        return true !== apply_filters( 'better_payment/campaign/comments_guarded', false );
    }

    /**
     * The SQL condition that leaves out every comment of a campaign.
     */
    public static function condition(): string {
        global $wpdb;

        return $wpdb->prepare(
            "{$wpdb->comments}.comment_post_ID NOT IN ( SELECT ID FROM {$wpdb->posts} WHERE post_type = %s )",
            self::POST_TYPE
        );
    }

    /**
     * Every `WP_Comment_Query`: lists, counts, widgets, core's REST list.
     *
     * @param mixed $clauses The query's clauses.
     * @return mixed
     */
    public static function hide_from_queries( $clauses ) {
        if ( ! is_array( $clauses ) || ! self::is_on() ) {
            return $clauses;
        }

        $where            = isset( $clauses['where'] ) ? trim( (string) $clauses['where'] ) : '';
        $clauses['where'] = '' === $where ? self::condition() : $where . ' AND ' . self::condition();

        return $clauses;
    }

    /**
     * Comment feeds build their own SQL: the site's feed and a campaign's own.
     *
     * @param mixed $where The feed's WHERE clause, starting with "WHERE".
     * @return mixed
     */
    public static function hide_from_feeds( $where ) {
        if ( ! is_string( $where ) || '' === trim( $where ) || ! self::is_on() ) {
            return $where;
        }

        return $where . ' AND ' . self::condition();
    }

    /**
     * Core's `/wp/v2/comments/{id}` reads a comment by id, past every query filter.
     *
     * @param mixed            $response Result so far.
     * @param mixed            $handler  The route's handler.
     * @param mixed            $request  The request (a `WP_REST_Request` from core).
     * @return mixed
     */
    public static function refuse_core_rest( $response, $handler, $request ) {
        if ( is_wp_error( $response ) || ! $request instanceof \WP_REST_Request ) {
            return $response;
        }

        if ( ! preg_match( '#^/wp/v2/comments/(\d+)$#', (string) $request->get_route(), $matches ) ) {
            return $response;
        }

        if ( ! self::is_on() ) {
            return $response;
        }

        $comment = get_comment( (int) $matches[1] );

        if ( ! $comment || self::POST_TYPE !== get_post_type( (int) $comment->comment_post_ID ) ) {
            return $response;
        }

        // Core's own answer for an id that names no comment.
        return new \WP_Error( 'rest_comment_invalid_id', __( 'Invalid comment ID.', 'better-payment' ), [ 'status' => 404 ] );
    }
}
