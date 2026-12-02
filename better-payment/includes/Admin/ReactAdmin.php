<?php

namespace Better_Payment\Lite\Admin;

use Better_Payment\Lite\Controller;
use Better_Payment\Lite\Admin\DB;
use Better_Payment\Lite\Classes\Helper;
use Better_Payment\Lite\MCP\Admin\ConnectGuide;
use Better_Payment\Lite\Traits\Helper as TraitsHelper;
use Better_Payment\Lite\Campaign\Templates\TemplateManager;

/**
 * Exit if accessed directly
 */
if (!defined('ABSPATH')) {
    exit;
}

/**
 * React Admin handler class
 * 
 * @since 1.5.0
 */
class ReactAdmin extends Controller
{
    use TraitsHelper;
    
    protected $pro_enabled;
    protected $page_slug_prefix;
    protected $file_version;
    
    /**
     * Constructor
     * 
     * @since 1.5.0
     */
    public function __construct($page_slug_prefix = 'better-payment')
    {
        $this->page_slug_prefix = $page_slug_prefix;
        $this->file_version = defined('WP_DEBUG') && WP_DEBUG ? time() : BETTER_PAYMENT_VERSION;
        $this->pro_enabled = apply_filters('better_payment/pro_enabled', false);
        
        add_action('init', [$this, 'handle_old_page_redirect']);
        add_action('admin_menu', [$this, 'register_menu']);
        add_action('admin_enqueue_scripts', [$this, 'enqueue_admin_assets']);
        add_action('admin_enqueue_scripts', [$this, 'customize_admin_footer']);

        //EL Editor Style
        add_action('elementor/editor/before_enqueue_scripts', [$this, 'editor_enqueue_scripts']);
    }

    /**
     * Handle old page redirect
     * 
     * @since 2.0.0
     */
    public function handle_old_page_redirect()
    {
        $target = self::legacy_page_redirect_url( $_GET ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only display parameters (admin page slug, transaction id); only redirects to another admin page.

        if ( '' !== $target ) {
            wp_safe_redirect( $target );
            exit;
        }
    }

    /**
     * Where a request for a removed admin page belongs, or '' when it is not one.
     *
     * - `better-payment-settings` (the old settings screen) goes to the dashboard.
     * - `better-payment-transactions` (the old transactions screen) goes to the Transactions tab,
     *   and to that transaction's details when the request names one with `action=view&id=…`.
     *   Admin notification e-mails sent before 2.4.2 link there from their View Transaction
     *   button, and an e-mail cannot be re-sent, so the old address must keep working.
     *
     * Nothing registers either slug, so without the redirect WordPress answers both with
     * "Sorry, you are not allowed to access this page". Only an admin request is redirected:
     * on the front end `page` is an ordinary query arg some other plugin may use.
     *
     * @since 2.4.2
     *
     * @param array $query The request's query args (`$_GET`), unsanitised.
     * @return string Unescaped admin URL, or ''.
     */
    public static function legacy_page_redirect_url( array $query ): string
    {
        if ( ! is_admin() || ! isset( $query['page'] ) || ! is_string( $query['page'] ) ) {
            return '';
        }

        $page = trim( sanitize_text_field( wp_unslash( $query['page'] ) ) );

        if ( 'better-payment-settings' === $page ) {
            return admin_url( 'admin.php?page=better-payment-admin&tab=dashboard' );
        }

        if ( Helper::LEGACY_TRANSACTIONS_PAGE !== $page ) {
            return '';
        }

        $action = isset( $query['action'] ) && is_string( $query['action'] ) ? sanitize_key( wp_unslash( $query['action'] ) ) : '';
        $id     = isset( $query['id'] ) && is_scalar( $query['id'] ) ? absint( $query['id'] ) : 0;

        if ( 'view' === $action && $id > 0 ) {
            return Helper::transaction_view_url( $id );
        }

        return admin_url( 'admin.php?page=better-payment-admin&tab=transactions' );
    }

    /**
	 * Enqueue editor scripts
	 * 
	 * @since 0.0.1
	 */
    public function editor_enqueue_scripts()
    {
        // bp icon font
        wp_enqueue_style(
            'bp-icon-admin-editor',
            BETTER_PAYMENT_ASSETS . '/icon/style.min.css',
            false,
            BETTER_PAYMENT_VERSION
        );
    }
    
    /**
     * Register admin menu for React SPA
     * 
     * @since 1.5.0
     */
    public function register_menu()
    {
        add_menu_page(
            __('Better Payment', 'better-payment'),
            __('Better Payment', 'better-payment'),
            'manage_options',
            $this->page_slug_prefix . '-admin',
            [$this, 'render_react_admin_page'],
            BETTER_PAYMENT_ASSETS . '/img/better-payment-icon-white-small.png',
            64
        );
        
        $submenu_page_list = apply_filters('better_payment/admin/get_submenu_page_list', array(
            $this->page_slug_prefix . '-admin&tab=dashboard'   => array(
                'title'      => __('Dashboard', 'better-payment'),
                'capability' => 'manage_options',
                'callback'   => [$this, 'render_react_admin_page'],
            ),
            $this->page_slug_prefix . '-admin&tab=campaigns'   => array(
                'title'      => __('Campaigns', 'better-payment'),
                'capability' => 'manage_options',
                'callback'   => [$this, 'render_react_admin_page'],
            ),
            $this->page_slug_prefix . '-admin&tab=transactions'   => array(
                'title'      => __('Transactions', 'better-payment'),
                'capability' => 'manage_options',
                'callback'   => [$this, 'render_react_admin_page'],
            ),
            $this->page_slug_prefix . '-admin&tab=subscriptions'   => array(
                'title'      => __('Subscriptions', 'better-payment'),
                'capability' => 'manage_options',
                'callback'   => [$this, 'render_react_admin_page'],
            ),
            $this->page_slug_prefix . '-admin&tab=analytics'   => array(
                'title'      => __('Analytics', 'better-payment'),
                'capability' => 'manage_options',
                'callback'   => [$this, 'render_react_admin_page'],
            ),
            $this->page_slug_prefix . '-admin&tab=settings'   => array(
                'title'      => __('Settings', 'better-payment'),
                'capability' => 'manage_options',
                'callback'   => [$this, 'render_react_admin_page'],
            ),
        ), $this->page_slug_prefix );

        foreach( self::sanitize_submenu_page_list( $submenu_page_list, [$this, 'render_react_admin_page'] ) as $slug => $setting ) {
            add_submenu_page(
                $this->page_slug_prefix . '-admin',
                $setting['title'],
                $setting['title'],
                $setting['capability'],
                $slug,
                $setting['callback']
            );
        }
        
        remove_submenu_page($this->page_slug_prefix . '-admin', $this->page_slug_prefix . '-admin');
    }

    /**
     * Normalize the filtered submenu list before it reaches add_submenu_page()
     *
     * Every entry is a tab of this React admin, so an entry whose callback cannot be
     * called renders the React page instead. WordPress does not check a submenu
     * callback when it is added, only when its page hook fires, and then a bad one is
     * a TypeError on PHP 8 (Pro 1.4.7's License entry pointed at a method its own class
     * lacks — issue #158). Entries that are not arrays or have no title are dropped.
     *
     * @param mixed    $submenu_page_list Filtered list, keyed by submenu slug.
     * @param callable $fallback          Callback for an entry whose own is not callable.
     * @return array
     * @since 2.5.0
     */
    public static function sanitize_submenu_page_list( $submenu_page_list, $fallback )
    {
        if ( ! is_array( $submenu_page_list ) ) {
            return array();
        }

        $sanitized = array();

        foreach ( $submenu_page_list as $slug => $setting ) {
            if ( ! is_string( $slug ) || '' === $slug || ! is_array( $setting ) || empty( $setting['title'] ) ) {
                continue;
            }

            $sanitized[ $slug ] = array(
                'title'      => (string) $setting['title'],
                'capability' => ! empty( $setting['capability'] ) ? (string) $setting['capability'] : 'manage_options',
                'callback'   => isset( $setting['callback'] ) && is_callable( $setting['callback'] ) ? $setting['callback'] : $fallback,
            );
        }

        return $sanitized;
    }
    
    /**
     * Render the React admin page
     *
     * @since 1.5.0
     */
    public function render_react_admin_page()
    {
        $initial_data = $this->get_initial_admin_data();
        
        add_filter('admin_body_class', function($classes) {
            return $classes . ' better-payment-admin-page';
        });
        
        remove_all_actions('admin_notices');
        remove_all_actions('all_admin_notices');
        
        ?>
        <div class="wrap">
            <div id="better-payment-admin-root">
                <!-- <div class="bp-loading-placeholder">
                    <div class="bp-loading-spinner"></div>
                    <p><?php //_e('Loading Better Payment Admin...', 'better-payment'); ?></p>
                </div> -->
            </div>
        </div>
        
        <script type="text/javascript">
            window.betterPaymentAdmin = <?php echo wp_json_encode($initial_data); ?>;
        </script>
        
        <style>
            .bp-loading-placeholder {
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                min-height: 400px;
                gap: 16px;
                color: #646970;
            }

            .bp-loading-spinner {
                width: 32px;
                height: 32px;
                border: 3px solid #f3f3f3;
                border-top: 3px solid #0073aa;
                border-radius: 50%;
                animation: bp-spin 1s linear infinite;
            }

            @keyframes bp-spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
            }

            .better-payment-admin {
                background: #f0f0f1;
                min-height: calc(100vh - 32px);
                margin: -20px -20px -20px -2px;
                padding: 0;
            }

            .wrap .better-payment-admin {
                margin: -20px -20px -20px -2px;
            }

            .better-payment-admin-page .notice,
            .better-payment-admin-page .error,
            .better-payment-admin-page .updated {
                display: none !important;
            }

            .better-payment-admin-page #adminmenumain {
                display: block !important;
            }

            .better-payment-admin-page #wpadminbar {
                display: block !important;
            }

            .better-payment-admin-page #wpfooter {
                display: block !important;
            }

            @media (max-width: 960px) {
                .folded .better-payment-admin {
                    margin-left: -2px;
                }
            }

            @media (max-width: 782px) {
                .auto-fold .better-payment-admin {
                    margin-left: -2px;
                }
            }
        </style>
        <?php
    }
    
    /**
     * Get initial data for React admin app
     * 
     * @since 1.5.0
     * @return array Initial data
     */
    private function get_initial_admin_data()
    {
        $settings = DB::get_settings();
        
        return [
            'apiUrl' => rest_url('better-payment/v1/'),
            'ajaxUrl' => admin_url('admin-ajax.php'),
            'nonce' => wp_create_nonce('wp_rest'),
            'importNonce' => wp_create_nonce('better_payment_transaction_import_nonce'),
            'logoUrl' => BETTER_PAYMENT_ASSETS . '/img/better-payment-icon-white-small.png',
            'adminUrl' => admin_url('admin.php?page=' . $this->page_slug_prefix . '-admin'),
            'adminPostUrl' => admin_url('admin-post.php'),
            'settings' => $settings,
            'proEnabled' => $this->pro_enabled,
            'currentUser' => [
                'id' => get_current_user_id(),
                'name' => wp_get_current_user()->display_name,
                'email' => wp_get_current_user()->user_email
            ],
            'currencies' => $this->get_currency_list(),
            // Code => name, the labels of Settings → General → Currency's menu.
            'currencyNames' => $this->get_currency_names_list(),
            // The codes transactions are actually stored in, for the Transactions currency filter.
            'currenciesInUse' => DB::currencies_in_use(),
            'userRoles' => $this->get_user_roles_list(),
            // What Role After Subscription Ends falls back to: `customer` only
            // where WooCommerce has created it, `subscriber` otherwise.
            'defaultInactiveRole' => DB::default_inactive_role(),
            'currencySymbol' => $this->get_currency_symbol( $settings['better_payment_settings_general_general_currency'] ),
            // Picker-facing, so retired designs stay out of it. The renderer
            // still needs get_all(); see TemplateManager::get_for_picker().
            'campaignTemplates' => array_values( TemplateManager::get_for_picker() ),
            'adminBaseUrl' => admin_url(),
            // How `payment_date` (UTC) is shown: the site's timezone, an IANA name or a
            // fixed offset such as `+06:00` (never '' — the `timezone_string` option is
            // empty on a site set to a manual UTC offset).
            'siteTimezone' => wp_timezone_string(),
            'mcp' => self::get_mcp_info(),
        ];
    }

    /**
     * What the Settings screen needs to describe MCP support on this site.
     *
     * Printed with wp_json_encode(), not wp_localize_script(), so the booleans
     * arrive as booleans. localize() casts every scalar to a string, which is what
     * made the campaign builder's proEnabled === true comparison false on every
     * install ever shipped.
     *
     * @since 2.5.0
     * @return array
     */
    public static function get_mcp_info()
    {
        return ConnectGuide::payload();
    }

    /**
     * Get the site's user roles as a role_key => display_name map.
     *
     * Used by the Settings page (E-commerce > Subscription) role selects.
     *
     * @since 2.3.2
     * @return array
     */
    private function get_user_roles_list()
    {
        $roles = [];

        foreach (wp_roles()->roles as $role_key => $role) {
            $roles[$role_key] = translate_user_role($role['name']);
        }

        return $roles;
    }

    /**
     * Customize admin footer text and version display
     *
     * @since 1.5.0
     */
    public function customize_admin_footer($hook)
    {
        // Only apply to Better Payment admin pages — including the campaign
        // builder page, whose hook is suffixed with 'bp-campaign-builder'
        // rather than the '-admin' slug, so it shares the same branded footer.
        if (
            strpos($hook, $this->page_slug_prefix . '-admin') === false
            && strpos($hook, 'bp-campaign-builder') === false
        ) {
            return;
        }

        add_filter('admin_footer_text', [$this, 'get_footer_text']);
        add_filter('update_footer', [$this, 'get_footer_version']);
    }

    /**
     * Get custom footer text
     *
     * @since 1.5.0
     * @return string
     */
    public function get_footer_text()
    {
        return __('Thank you for using <a href="https://betterpayment.co/" target="_blank">Better Payment</a>', 'better-payment');
    }

    /**
     * Get footer version text
     *
     * @since 1.5.0
     * @return string
     */
    public function get_footer_version()
    {
        $free_version = BETTER_PAYMENT_VERSION;

        // Check if Pro version is installed and active
        if ($this->pro_enabled && defined('BETTER_PAYMENT_PRO_VERSION')) {
            $pro_version = BETTER_PAYMENT_PRO_VERSION;
            return '<span class="bp-footer-version-divider">'
                /* translators: %s: Better Payment (free) version number, wrapped in a badge. */
                . sprintf( __( 'Free Version %s', 'better-payment' ), '<span class="bp-footer-version">' . $free_version . '</span>' )
                . '</span> <span>'
                /* translators: %s: Better Payment Pro version number, wrapped in a badge. */
                . sprintf( __( 'Pro Version %s', 'better-payment' ), '<span class="bp-footer-version">' . $pro_version . '</span>' )
                . '</span>';
        }

        return '<span class="bp-free-version"><span>' . __( 'Free Version', 'better-payment' ) . '</span> <span class="bp-footer-version">' . $free_version . '</span> </span>';
    }

    /**
     * Enqueue admin assets for React app
     * 
     * @since 1.5.0
     */
    public function enqueue_admin_assets($hook)
    {
        if (strpos($hook, $this->page_slug_prefix . '-admin') === false) {
            return;
        }
        
        wp_enqueue_script('wp-element');
        wp_enqueue_script('wp-api-fetch');
        wp_enqueue_script('wp-components');
        wp_enqueue_script('wp-i18n');
        
        wp_enqueue_script('wp-element');
        wp_enqueue_script('wp-hooks');
        wp_enqueue_script('wp-i18n');
        wp_enqueue_script('wp-api-fetch');
        wp_enqueue_script('react');
        wp_enqueue_script('react-dom');
        
        $admin_js_file = BETTER_PAYMENT_ASSETS . '/admin/admin.min.js';
        $admin_css_file = BETTER_PAYMENT_ASSETS . '/admin/admin.min.css';
        
        if (!file_exists(BETTER_PAYMENT_PATH . '/assets/admin/admin.min.js')) {
            $admin_js_file = BETTER_PAYMENT_ASSETS . '/admin/admin.js';
        }
        
        if (!file_exists(BETTER_PAYMENT_PATH . '/assets/admin/admin.min.css')) {
            $admin_css_file = BETTER_PAYMENT_ASSETS . '/admin/admin.css';
        }
        
        wp_enqueue_script(
            'better-payment-react-admin',
            $admin_js_file,
            // wp-date: the date calendars read the site's week start and month names from it.
            ['wp-element', 'wp-hooks', 'wp-i18n', 'wp-api-fetch', 'wp-date', 'react', 'react-dom'],
            $this->file_version,
            true
        );
        
        wp_enqueue_style(
            'better-payment-react-admin',
            $admin_css_file,
            [],
            $this->file_version
        );

        // Styles for the screens only Pro renders (receipt modal, Analytics, refund card,
        // licence page) ship with Better Payment Pro, which depends on this handle.

        // Campaign-list CSS contains the template-select modal styles needed on this page too.
        $campaign_list_css = BETTER_PAYMENT_ASSETS . '/admin/campaign-list/campaign-list.min.css';
        if ( file_exists( BETTER_PAYMENT_PATH . '/assets/admin/campaign-list/campaign-list.min.css' ) ) {
            wp_enqueue_style(
                'bp-campaign-list',
                $campaign_list_css,
                [],
                $this->file_version
            );
        }
        
        wp_add_inline_script(
            'better-payment-react-admin',
            'wp.apiFetch.use(wp.apiFetch.createNonceMiddleware("' . wp_create_nonce('wp_rest') . '"));',
            'before'
        );
        $page_slug = $this->page_slug_prefix . '-admin';
        $admin_base_url = admin_url('admin.php?page=' . $this->page_slug_prefix . '-admin');
        $inline_spa_nav = "(function(){\n\n  var PAGE_SLUG = '" . esc_js($page_slug) . "';\n  var BASE_URL = '" . esc_url($admin_base_url) . "';\n\n  function getTabFromUrl(){\n    var params = new URLSearchParams(window.location.search);\n    return params.get('tab') || 'dashboard';\n  }\n\n  function buildUrl(tab){\n    var url = new URL(BASE_URL, window.location.origin);\n    url.searchParams.set('tab', tab);\n    return url.toString();\n  }\n\n  function setActiveSubmenu(tab){\n    try {\n      var top = document.getElementById('toplevel_page_'+PAGE_SLUG);\n      if(!top) return;\n      var submenu = top.querySelector('.wp-submenu');\n      if(!submenu) return;\n      // remove current from all\n      submenu.querySelectorAll('li').forEach(function(li){ li.classList.remove('current'); });\n      // match link by tab param\n      var target = Array.prototype.find.call(submenu.querySelectorAll('a'), function(a){ return a.href && a.href.indexOf('page='+PAGE_SLUG) !== -1 && a.href.indexOf('tab='+tab) !== -1; });\n      if(target && target.parentElement){ target.parentElement.classList.add('current'); }\n      // ensure top-level marked as current submenu\n      top.classList.add('wp-has-current-submenu');\n      top.classList.add('current');\n    } catch(e){}\n  }\n\n  // Global navigate helper used by WP menu interceptors and can be used by React too\n  window.betterPaymentNavigate = function(tab, method){\n    if(!tab){ tab = 'dashboard'; }\n    var m = method === 'replace' ? 'replaceState' : 'pushState';\n    var url = buildUrl(tab);\n    try { window.history[m]({}, '', url); } catch(e){}\n    setActiveSubmenu(tab);\n    window.dispatchEvent(new CustomEvent('bp:navigate', { detail: { tab: tab } }));\n  };\n\n  // Intercept WP submenu clicks under our menu only\n  function clickHandler(e){\n    var link = e.target.closest('#toplevel_page_'+PAGE_SLUG+' .wp-submenu a');\n    if(!link) return;\n    var href = link.getAttribute('href') || '';\n    if(href.indexOf('page='+PAGE_SLUG) === -1) return;\n    e.preventDefault();\n    var url = new URL(href, window.location.origin);\n    var tab = url.searchParams.get('tab') || 'dashboard';\n    window.betterPaymentNavigate(tab, 'push');\n  }\n  document.addEventListener('click', clickHandler, true);\n\n  // Reflect browser back/forward\n  window.addEventListener('popstate', function(){ setActiveSubmenu(getTabFromUrl()); });\n\n  // Reflect initial state on load\n  document.addEventListener('DOMContentLoaded', function(){ setActiveSubmenu(getTabFromUrl()); });\n\n  // Also respond to React-driven page changes (optional hook)\n  window.addEventListener('bp:page-changed', function(e){ if(e && e.detail && e.detail.tab){ setActiveSubmenu(e.detail.tab); } });\n\n})();";
        wp_add_inline_script('better-payment-react-admin', $inline_spa_nav, 'after');
    }
}
