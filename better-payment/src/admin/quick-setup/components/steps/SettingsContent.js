/**
 * SettingsContent Component
 *
 * Payment gateway and feature toggles configuration
 */

import SelectMenu from '../../../components/settings/SelectMenu';
import { currencyMenuOptions } from '../../../utils/selectMenu';

export default function SettingsContent( {
	data,
	currencies,
	currencyNames,
	onDataChange,
	onNext,
} ) {
	return (
		<div className="bp-wizard__content bp-wizard__content--settings">
			<div className="bp-settings">
				<div className="bp-settings__grid">
					<div className="bp-setting-card">
						<div className="bp-setting-card__details">
							<h3 className="bp-setting-card__title">PayPal</h3>
							<p className="bp-setting-card__description">
								Enable PayPal if you want to offer payment
								options through PayPal.
								<a
									href="//betterpayment.co/docs/set-up-paypal-account-with-better-payment/"
									target="_blank"
									className="bp-link"
								>
									See documentation.
								</a>
							</p>
						</div>
						<label className="bp-toggle">
							<input
								type="checkbox"
								name="better_payment_settings_general_general_paypal"
								value={
									data?.better_payment_settings_general_general_paypal
								}
								checked={
									data.better_payment_settings_general_general_paypal ===
									'yes'
								}
								onChange={ ( e ) =>
									onDataChange( {
										...data,
										better_payment_settings_general_general_paypal:
											e.target.checked ? 'yes' : 'no',
									} )
								}
							/>
							<span className="bp-toggle__slider"></span>
						</label>
					</div>

					<div className="bp-setting-card">
						<div className="bp-setting-card__details">
							<h3 className="bp-setting-card__title">Stripe</h3>
							<p className="bp-setting-card__description">
								Enable Stripe if you want to offer payment
								options through Stripe.
								<a
									href="//betterpayment.co/docs/set-up-stripe-account-with-better-payment/"
									target="_blank"
									className="bp-link"
								>
									See documentation.
								</a>
							</p>
						</div>
						<label className="bp-toggle">
							<input
								type="checkbox"
								name="better_payment_settings_general_general_stripe"
								value={
									data?.better_payment_settings_general_general_stripe
								}
								checked={
									data.better_payment_settings_general_general_stripe ===
									'yes'
								}
								onChange={ ( e ) =>
									onDataChange( {
										...data,
										better_payment_settings_general_general_stripe:
											e.target.checked ? 'yes' : 'no',
									} )
								}
							/>
							<span className="bp-toggle__slider"></span>
						</label>
					</div>

					<div className="bp-setting-card">
						<div className="bp-setting-card__details">
							<h3 className="bp-setting-card__title">Paystack</h3>
							<p className="bp-setting-card__description">
								Enable Paystack if you want to offer payment
								options through Paystack.
								<a
									href="//betterpayment.co/docs/set-up-paystack-account-with-better-payment/"
									target="_blank"
									className="bp-link"
								>
									See documentation.
								</a>
							</p>
						</div>
						<label className="bp-toggle">
							<input
								type="checkbox"
								name="better_payment_settings_general_general_paystack"
								value={
									data?.better_payment_settings_general_general_paystack
								}
								checked={
									data.better_payment_settings_general_general_paystack ===
									'yes'
								}
								onChange={ ( e ) =>
									onDataChange( {
										...data,
										better_payment_settings_general_general_paystack:
											e.target.checked ? 'yes' : 'no',
									} )
								}
							/>
							<span className="bp-toggle__slider"></span>
						</label>
					</div>

					<div className="bp-setting-card">
						<div className="bp-setting-card__details">
							<div className="bp-setting-card__title-wrap">
								<h3 className="bp-setting-card__title">
									Subscriber Dashboard
								</h3>
							</div>
							<p className="bp-setting-card__description">
								Enable User Dashboard to provide personalized
								subscriber transaction previews.
								<a
									href="//betterpayment.co/docs/user-dashboard-using-better-payment/"
									target="_blank"
									className="bp-link"
								>
									See documentation.
								</a>
							</p>
						</div>
						{ /* The User Dashboard is a free feature (default on, switchable in Settings),
                            so its toggle works for everyone. It used to be disabled with a Pro crown
                            on free installs, which read as a free feature locked behind Pro
                            (WordPress.org Guideline 5, issue #147). */ }
						<label className="bp-toggle">
							<input
								type="checkbox"
								name="better_payment_settings_general_general_user_dashboard"
								value={
									data?.better_payment_settings_general_general_user_dashboard
								}
								checked={
									data.better_payment_settings_general_general_user_dashboard ===
									'yes'
								}
								onChange={ ( e ) =>
									onDataChange( {
										...data,
										better_payment_settings_general_general_user_dashboard:
											e.target.checked ? 'yes' : 'no',
									} )
								}
							/>
							<span className="bp-toggle__slider"></span>
						</label>
					</div>

					<div className="bp-setting-card">
						<div className="bp-setting-card__header">
							<h3 className="bp-setting-card__title">
								Fundraising Campaign
							</h3>
							<p className="bp-setting-card__description">
								Enable Fundraising Campaign to run donations,
								crowdfunding or any kind of campaign.
								<a
									href="//betterpayment.co/docs/configure-fundraising-campaign-in-better-payment/"
									target="_blank"
									className="bp-link"
								>
									See documentation.
								</a>
							</p>
						</div>
						<label className="bp-toggle">
							<input
								type="checkbox"
								name="better_payment_settings_general_general_fundraising_campaign"
								value={
									data?.better_payment_settings_general_general_fundraising_campaign
								}
								checked={
									data.better_payment_settings_general_general_fundraising_campaign ===
									'yes'
								}
								onChange={ ( e ) =>
									onDataChange( {
										...data,
										better_payment_settings_general_general_fundraising_campaign:
											e.target.checked ? 'yes' : 'no',
									} )
								}
							/>
							<span className="bp-toggle__slider"></span>
						</label>
					</div>

					<div className="bp-setting-card">
						<div className="bp-setting-card__details">
							<h3 className="bp-setting-card__title">
								Email Notifications
							</h3>
							<p className="bp-setting-card__description">
								Turn on email notifications to get real-time
								updates on status of each payment transaction
								for both owner & customer.
							</p>
						</div>
						<label className="bp-toggle">
							<input
								type="checkbox"
								name="better_payment_settings_general_general_email"
								value={
									data?.better_payment_settings_general_general_email
								}
								checked={
									data.better_payment_settings_general_general_email ===
									'yes'
								}
								onChange={ ( e ) =>
									onDataChange( {
										...data,
										better_payment_settings_general_general_email:
											e.target.checked ? 'yes' : 'no',
									} )
								}
							/>
							<span className="bp-toggle__slider"></span>
						</label>
					</div>

					<div className="bp-setting-card bp-setting-card--full">
						<div className="bp-setting-card__info">
							<h3
								id="bp-wizard-currency-label"
								className="bp-setting-card__title"
							>
								Currency
							</h3>
							<p className="bp-setting-card__description">
								Select the default currency for each
								transaction. You can also overwrite this setting
								from each form control.
							</p>
						</div>
						{ /* The Settings page's own select menu, so the two
						     Currency fields look and behave alike. */ }
						<div className="bp-setting-card__menu">
							<SelectMenu
								id="bp-wizard-currency"
								labelledBy="bp-wizard-currency-label"
								options={ currencyMenuOptions(
									currencies,
									currencyNames
								) }
								value={
									data?.better_payment_settings_general_general_currency ||
									'USD'
								}
								onChange={ ( currency ) =>
									onDataChange( {
										...data,
										better_payment_settings_general_general_currency:
											currency,
									} )
								}
							/>
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}
