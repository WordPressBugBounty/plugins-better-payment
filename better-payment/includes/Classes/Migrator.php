<?php

namespace Better_Payment\Lite\Classes;

/**
 * Exit if accessed directly
 */
if (!defined('ABSPATH')) {
    exit;
}

/**
 * The plugin migrator class
 * 
 * @since 0.0.2
 */
class Migrator
{

    /**
     * Initialize the plugin
     * 
     * @since 0.0.2
     */
    public static function migrator() {
        self::create_missing_tables();
        self::update_tables();
    }

    /**
     * Create any table added since this install was activated (dbDelta is
     * idempotent). The migrator only runs once per version change, so an
     * existing install picks up e.g. the better_payment_subscription_order table
     * on its first load after an update — activation never re-runs there.
     *
     * Kept separate from update_tables(), which stays ALTER-only: the test
     * environment rewrites CREATE TABLE to CREATE TEMPORARY TABLE, so a
     * create inside a column-migration test would shadow the real table.
     *
     * @since 2.4.0
     */
    public static function create_missing_tables() {
        ( new \Better_Payment\Lite\Installer() )->create_tables();
    }

    /**
     * Update the plugin tables
     *
     * @since 0.0.2
     */
    public static function update_tables() {
        //Add column
        // `refund_info` is Pro's: only Pro's refunds write it, and Better Payment Pro
        // 1.4.4+ adds the column itself (Pro Installer::add_refund_info_column()). Lite
        // still adds it, idempotently, as a data guard for Pro 1.4.3: that Pro relies
        // on Lite for it, and on a fresh install its refund would reach the gateway
        // and then fail to record, leaving a refunded row marked paid. Stop once no
        // supported site can run Pro 1.4.3.
        self::add_column( 'refund_info', 'longtext' );
        self::add_column( 'campaign_id', 'text' );
    }
    
    /**
     * Option recording that the `campaign_id` index was handled on this site.
     *
     * @since 2.5.2
     */
    const CAMPAIGN_INDEX_OPTION = 'better_payment_campaign_id_index';

    /**
     * Transient held while an attempt to add the index runs, and for an hour after one that
     * did not finish.
     *
     * @since 2.5.2
     */
    const CAMPAIGN_INDEX_LOCK = 'better_payment_campaign_id_index_try';

    /**
     * The `campaign_id` index: name, and the prefix length indexed.
     *
     * `campaign_id` is a `text` column, so MySQL needs a prefix length. A builder campaign
     * stores a post id and an Elementor Fundraising widget `bp_campaign_{page}_{postfix}`;
     * 40 characters cover both.
     *
     * @since 2.5.2
     */
    const CAMPAIGN_INDEX_NAME   = 'campaign_id';
    const CAMPAIGN_INDEX_LENGTH = 40;

    /**
     * Once per site: index `campaign_id`, so a report grouped or filtered by campaign does
     * not read every transaction row.
     *
     * Not tied to a version change, so an install already on this version gets it too. It
     * runs only in wp-admin (never admin-ajax, which serves the public payment handlers),
     * WP-Cron or WP-CLI: an ALTER on a large table must not hold a visitor's page or a
     * donor's payment. One attempt runs at a time, and a failed one is retried after an hour.
     *
     * @since 2.5.2
     *
     * @return void
     */
    public static function maybe_add_campaign_index() {
        if ( '1' === (string) get_option( self::CAMPAIGN_INDEX_OPTION, '' ) ) {
            return;
        }

        if ( ! is_admin() && ! wp_doing_cron() && ! ( defined( 'WP_CLI' ) && WP_CLI ) ) {
            return;
        }

        // is_admin() is true for every admin-ajax.php request, the public payment handlers
        // included: the ALTER must not run inside a donor's payment.
        if ( wp_doing_ajax() ) {
            return;
        }

        // One attempt at a time, and a pause after one that did not finish. Without it every
        // request that arrives while the index is still being built starts its own ALTER, and
        // a database user that may not ALTER is asked again on every admin request.
        if ( get_transient( self::CAMPAIGN_INDEX_LOCK ) ) {
            return;
        }
        set_transient( self::CAMPAIGN_INDEX_LOCK, 1, HOUR_IN_SECONDS );

        if ( self::add_campaign_index() ) {
            update_option( self::CAMPAIGN_INDEX_OPTION, '1' );
            delete_transient( self::CAMPAIGN_INDEX_LOCK );
        }
    }

    /**
     * Add the `campaign_id` index when the column exists and the index does not.
     *
     * @since 2.5.2
     *
     * @return bool True when the index exists afterwards; false when the column is not
     *              there yet (the caller tries again on a later request).
     */
    public static function add_campaign_index() {
        global $wpdb;

        $table_name = "{$wpdb->prefix}better_payment";

        $columns = $wpdb->get_col( "DESC $table_name", 0 ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- table name from $wpdb->prefix; schema introspection of the plugin custom table, no WP API.
        if ( ! in_array( 'campaign_id', (array) $columns, true ) ) {
            return false;
        }

        $existing = $wpdb->get_results( $wpdb->prepare( "SHOW INDEX FROM $table_name WHERE Key_name = %s", self::CAMPAIGN_INDEX_NAME ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- table name from $wpdb->prefix; schema introspection of the plugin custom table, no WP API.
        if ( ! empty( $existing ) ) {
            return true;
        }

        $suppress = $wpdb->suppress_errors();
        // Table name from $wpdb->prefix; the index name and length are class constants.
        $added = $wpdb->query( "ALTER TABLE $table_name ADD INDEX " . self::CAMPAIGN_INDEX_NAME . ' (campaign_id(' . (int) self::CAMPAIGN_INDEX_LENGTH . '))' ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.DirectDatabaseQuery.SchemaChange, PluginCheck.Security.DirectDB.UnescapedDBParameter -- see the comment above; adds an index to the plugin custom table, no WP API.
        $wpdb->suppress_errors( $suppress );

        return false !== $added;
    }

    private static function add_column( $column_name, $column_type ) {
        global $wpdb;
        $wpdb->hide_errors();
        $table_name = "{$wpdb->prefix}better_payment";
        
        // $row = $wpdb->get_results(  "SELECT column_name FROM INFORMATION_SCHEMA.COLUMNS WHERE table_name = '$table_name' AND column_name = '$column_name'"  );
        
        $columns = $wpdb->get_col( "DESC $table_name", 0 ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- table name from $wpdb->prefix; schema introspection of the plugin custom table, no WP API.
        
        if (in_array($column_name, $columns)) {
            return;
        }
        
        // Identifiers cannot be placeholders, so this ran through prepare() with none, which
        // WordPress reports as _doing_it_wrong. Both values are literals from update_tables();
        // anything that is not a plain identifier and type is refused rather than run.
        if ( ! preg_match( '/^[a-z_][a-z0-9_]*$/', $column_name ) || ! preg_match( '/^[a-z]+(\(\d+(,\d+)?\))?$/', $column_type ) ) {
            return;
        }

        // Table name from $wpdb->prefix; column name and type validated above.
        $wpdb->query( "ALTER TABLE $table_name ADD $column_name $column_type" ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.DirectDatabaseQuery.SchemaChange, PluginCheck.Security.DirectDB.UnescapedDBParameter -- see the comment above; adds a column to the plugin custom table, no WP API.
    }
}
