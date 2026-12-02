<?php

namespace Better_Payment\Lite\Admin;

use Better_Payment\Lite\Controller;

/**
 * Exit if accessed directly
 */
if (!defined('ABSPATH')) {
    exit;
}

/**
 * Settings persistence helpers.
 *
 * This class used to render the PHP admin — the settings page, the transactions
 * list and single view, the analytics page — and register their AJAX handlers.
 * The admin is React now (Admin\ReactAdmin + API\AdminAPI) and this class was
 * never instantiated, so all of that was unreachable and has been removed. What
 * remains are the three static helpers live code still calls: the quick-setup
 * wizard (Setup_Wizard::save_setup_wizard_data) and the Elementor bootstrap in
 * better-payment.php.
 *
 * @since 0.0.1
 */
class Settings extends Controller
{
	/**
	 * Store what the Quick Setup wizard posts, over what the site already holds.
	 *
	 * The base is the stored option with the defaults under it (DB::get_settings()),
	 * so a key that is in no default list (a webhook secret, an add-on's key) stays.
	 * It used to be the other way round: the defaults were laid over the stored
	 * values, so every setting not posted went back to its default.
	 *
	 * A posted value is taken only for a key the site already has, and only when it
	 * is not empty and differs from the stored one. The wizard posts every setting
	 * back, changed or not; storing only the changed ones keeps a stored value that
	 * sanitize_text_field() would alter (line breaks, markup) exactly as it was.
	 *
	 * @param mixed $posted_fields List of `[ 'name' => key, 'value' => value ]`; anything else stores nothing.
	 * @return void
	 * @since 0.0.1
	 */
	public static function save_settings($posted_fields = [])
	{
		$saved_settings = DB::get_settings();

		if (!is_array($posted_fields)) {
			return;
		}

		$new_posted_fields = [];

		foreach ($posted_fields as $posted_field) {
			if (is_array($posted_field) && isset($posted_field['name']) && is_string($posted_field['name']) && array_key_exists('value', $posted_field)) {
				$new_posted_fields[$posted_field['name']] = $posted_field['value'];
			}
		}

		if (!count($new_posted_fields)) {
			return;
		}

		$data = [];

		foreach ($saved_settings as $key => $stored) {
			$data[$key] = self::is_changed_value($new_posted_fields, $key, $stored)
				? self::sanitize_field($key, $new_posted_fields[$key])
				: $stored;
		}

		DB::update_settings($data);
	}

	/**
	 * Whether the request holds a new value for a setting.
	 *
	 * @since 2.5.2
	 *
	 * @param array  $posted Posted values by key.
	 * @param string $key    Setting key.
	 * @param mixed  $stored The value the site holds.
	 * @return bool False for a key not posted, a value that is not text, an empty
	 *              value, and a value equal to the stored one.
	 */
	private static function is_changed_value($posted, $key, $stored)
	{
		if (!isset($posted[$key]) || !is_scalar($posted[$key])) {
			return false;
		}

		$value = (string) $posted[$key];

		if ('' === $value) {
			return false;
		}

		return !is_scalar($stored) || (string) $stored !== $value;
	}

	/**
	 * Save default settings
	 *
	 * @since 0.0.1
	 */
	public static function save_default_settings($reset = 0)
	{
		$default_settings = DB::default_settings();
		$saved_settings = DB::get_settings();

		//Do nothing : if already saved && not reset
		if (!empty($saved_settings) && (!$reset)) {
			return false;
		}

		return DB::update_settings($default_settings);
	}

	/**
	 * This function is responsible for the data sanitization
	 *
	 * @param array $field
	 * @param string|array $value
	 * @return string|array
	 * @since 0.0.1
	 */
	public static function sanitize_field($field, $value)
	{
		if (isset($field['sanitize']) && !empty($field['sanitize'])) {
			if (function_exists($field['sanitize'])) {
				$value = call_user_func($field['sanitize'], $value);
			}
			return $value;
		}

		if (is_array($field) && isset($field['type'])) {
			switch ($field['type']) {
				case 'text':
					$value = sanitize_text_field($value);
					break;
				case 'textarea':
					$value = sanitize_textarea_field($value);
					break;
				case 'email':
					$value = sanitize_email($value);
					break;
				default:
					return $value;
					break;
			}
		} else {
			$value = sanitize_text_field($value);
		}

		return $value;
	}
}
