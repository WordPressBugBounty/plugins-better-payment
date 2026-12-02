import {
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	currencyChoices,
	getCampaignCurrencySymbol,
	resolveCampaignCurrency,
	unsupportedGateways,
} from '../utils/currency';
import ThemeColors from './ThemeColors';
import SegmentedControl from './SegmentedControl';
import SearchSelect from './SearchSelect';
import Collapse from './Collapse';
import { placeDropdown } from '../utils/dropSide';
import DatePopover, { getStartOfWeek } from '../ai/DatePopover';
import {
	acceptDonationsHint,
	acceptsEndDate,
	canStopTakingDonations,
	closeOnGoalHint,
	closureNotice,
	defaultClosedMessage,
	endDateShortcuts,
	isClosedManually,
	settingsClosure,
	siteToday,
} from '../utils/lifecycle';
import {
	canStepDown,
	goalCountLabel,
	goalInputValue,
	goalType,
	goalTypeChoices,
	isCountGoal,
	stepGoal,
} from '../utils/campaignGoal';
import {
	currentSection,
	endDateFact,
	goalFact,
	settingsSections,
	statusLabel,
} from '../utils/settingsStatus';

/**
 * Settings tab — the campaign's own settings, as a page of cards.
 *
 *   Status strip — whether the campaign takes donations now, its goal and its
 *                  end date, read from the settings on the page. The reason a
 *                  campaign is closed (`.bp-settings-lifecycle-notice`) is here.
 *   Section nav  — one button per card; it follows the scroll.
 *   Goal         — currency, goal type, target, and "stop at the goal".
 *   Availability — "Accept donations" (`bpc_status`), the ending date, and what
 *                  visitors read once the campaign stops (Campaign\CampaignLifecycle).
 *   Appearance   — the campaign background.
 *   Advanced     — the campaign's own CSS classes.
 */

// The line a section's top must reach to count as the one being read.
const READING_LINE = 96;
// Space kept above a card the nav scrolled to.
const CARD_GAP = 16;

/**
 * One card of the Settings tab.
 *
 * @param {Object}      props
 * @param {string}      props.id          Anchor id; the nav scrolls to it.
 * @param {string}      props.title       Heading.
 * @param {string}      props.description One line under the heading.
 * @param {string}      props.className   Extra class.
 * @param {JSX.Element} props.children    Fields.
 * @return {JSX.Element} Card.
 */
function Section( { id, title, description, className = '', children } ) {
	return (
		<section
			id={ id }
			className={ `bp-settings-section ${ className }`.trim() }
			aria-labelledby={ `${ id }-title` }
		>
			<div className="bp-settings-section__header">
				<h3 id={ `${ id }-title` }>{ title }</h3>
				{ description && (
					<p className="bp-settings-section__description">
						{ description }
					</p>
				) }
			</div>
			<div className="bp-settings-section__body">{ children }</div>
		</section>
	);
}

/**
 * The section nav: a button per card. It marks the card being read as the
 * view scrolls, and scrolls to a card on click.
 *
 * @param {Object} props
 * @param {Object} props.rootRef Ref of the tab's root element.
 * @return {JSX.Element} Nav.
 */
function SectionNav( { rootRef } ) {
	const sections = settingsSections();
	const [ active, setActive ] = useState( sections[ 0 ].id );
	// The card a click chose. It stays marked while the view glides there: at
	// the end of the page a short card never reaches the reading line, and the
	// scroll would mark the last card instead of the one that was clicked.
	const pinned = useRef( '' );

	useEffect( () => {
		const root = rootRef.current;
		const view = root?.closest( '.bp-cb-settings-view' );
		if ( ! root || ! view ) {
			return undefined;
		}

		let frame = 0;
		const measure = () => {
			frame = 0;
			if ( pinned.current ) {
				return;
			}
			const viewTop = view.getBoundingClientRect().top;
			const tops = settingsSections()
				.map( ( { id } ) => {
					const el = root.querySelector( `#${ id }` );
					return el
						? { id, top: el.getBoundingClientRect().top - viewTop }
						: null;
				} )
				.filter( Boolean );
			const atEnd =
				view.scrollTop > 0 &&
				view.scrollTop + view.clientHeight >= view.scrollHeight - 2;
			setActive( currentSection( tops, READING_LINE, atEnd ) );
		};
		const onScroll = () => {
			if ( ! frame ) {
				frame = window.requestAnimationFrame( measure );
			}
		};

		// The reader's own scrolling takes over again.
		const unpin = () => {
			pinned.current = '';
		};
		const userScrolls = [ 'wheel', 'touchmove', 'keydown', 'pointerdown' ];

		view.addEventListener( 'scroll', onScroll, { passive: true } );
		userScrolls.forEach( ( type ) =>
			view.addEventListener( type, unpin, { passive: true } )
		);
		window.addEventListener( 'resize', onScroll );
		measure();

		return () => {
			view.removeEventListener( 'scroll', onScroll );
			userScrolls.forEach( ( type ) =>
				view.removeEventListener( type, unpin )
			);
			window.removeEventListener( 'resize', onScroll );
			if ( frame ) {
				window.cancelAnimationFrame( frame );
			}
		};
	}, [ rootRef ] );

	const goTo = ( id ) => {
		const el = rootRef.current?.querySelector( `#${ id }` );
		const view = rootRef.current?.closest( '.bp-cb-settings-view' );
		if ( ! el || ! view ) {
			return;
		}
		const calm = window.matchMedia?.(
			'(prefers-reduced-motion: reduce)'
		)?.matches;
		// The view only. `scrollIntoView()` also scrolls the window, which
		// carried the top bar (and Save) off the screen.
		view.scrollTo( {
			top:
				view.scrollTop +
				el.getBoundingClientRect().top -
				view.getBoundingClientRect().top -
				CARD_GAP,
			behavior: calm ? 'auto' : 'smooth',
		} );
		pinned.current = id;
		setActive( id );
	};

	return (
		<nav
			className="bp-settings-nav"
			aria-label={ __( 'Settings sections', 'better-payment' ) }
		>
			{ sections.map( ( { id, label } ) => (
				<button
					key={ id }
					type="button"
					className={ `bp-settings-nav__item${
						active === id ? ' is-active' : ''
					}` }
					aria-current={ active === id ? 'true' : undefined }
					onClick={ () => goTo( id ) }
				>
					{ label }
				</button>
			) ) }
		</nav>
	);
}

/**
 * The Ending Date field: no day before today (site time) can be picked or typed.
 *
 * Three ways in, one rule (`acceptsEndDate()`):
 *
 *   - type it: the input shows a draft of its own. A date typed on the keyboard
 *     passes through values such as year 0002 on the way to 2027, so each
 *     keystroke cannot be judged and thrown back; the draft reaches the campaign
 *     only once it names a day the field takes, and a draft it does not take is
 *     dropped on blur;
 *   - pick it from the builder's own calendar (`DatePopover`, the one the AI
 *     wizard uses), which opens under the field in place of the browser's;
 *   - a shortcut: 30, 60 or 90 days from today, or no end date.
 *
 * A campaign that already ended keeps showing its stored date.
 *
 * @param {Object}   props
 * @param {string}   props.value    `bpc_end_date`.
 * @param {Function} props.onChange Called with a value the field takes.
 * @return {JSX.Element} Field, shortcuts, hint and, for a refused date, why.
 */
function EndDateField( { value, onChange } ) {
	const [ draft, setDraft ] = useState( value );
	const [ open, setOpen ] = useState( false );
	const wrap = useRef( null );
	const today = siteToday();

	// The stored date changed elsewhere (a load, the AI Assistant).
	useEffect( () => {
		setDraft( value );
	}, [ value ] );

	// Where the calendar opens: under the field, or above it when there is no
	// room under and there is above; with room on neither side, under, and the
	// view scrolls to it. The view only: scrolling the window would carry the
	// top bar off the screen. Before paint, so it never jumps.
	const [ above, setAbove ] = useState( false );
	useLayoutEffect( () => {
		if ( ! open ) {
			setAbove( false );
			return;
		}
		const field = wrap.current?.querySelector( '.bp-settings-date__field' );
		const pop = wrap.current?.querySelector( '.bp-cb-aiw__datepop' );
		const view = wrap.current?.closest( '.bp-cb-settings-view' );
		if ( ! field || ! pop || ! view ) {
			return;
		}
		const place = placeDropdown( field, pop, view );
		setAbove( place.side === 'above' );
		if ( place.scroll > 0 ) {
			view.scrollTo( { top: view.scrollTop + place.scroll } );
		}
	}, [ open ] );

	const take = ( next ) => {
		setDraft( next );
		if ( acceptsEndDate( next, today ) ) {
			onChange( next );
		}
	};
	const refused = draft !== value && ! acceptsEndDate( draft, today );

	return (
		<>
			{ /* Escape closes the calendar from the field too. The calendar's own
			     listener is attached after it paints, a moment a quick key can beat. */ }
			{ /* eslint-disable-next-line jsx-a11y/no-static-element-interactions */ }
			<div
				className={ `bp-settings-date${ above ? ' is-above' : '' }` }
				ref={ wrap }
				onKeyDown={ ( e ) => {
					if ( open && e.key === 'Escape' ) {
						setOpen( false );
					}
				} }
			>
				<div className="bp-settings-date__field">
					<input
						id="bp-settings-end-date"
						type="date"
						min={ today }
						value={ draft }
						aria-describedby={
							refused ? 'bp-settings-end-date-refused' : undefined
						}
						onChange={ ( e ) => take( e.target.value ) }
						onBlur={ () => setDraft( value ) }
					/>
					<button
						type="button"
						className="bp-settings-date__open"
						aria-label={ __(
							'Open the calendar',
							'better-payment'
						) }
						aria-expanded={ open }
						// It covers the field from the end of the date to its right
						// edge, so a click anywhere but on the date opens the
						// calendar, and the date itself stays typeable.
						//
						// The calendar closes on a mousedown outside itself; this
						// button is outside, and would close and reopen it.
						onMouseDown={ ( e ) => e.stopPropagation() }
						onClick={ () => setOpen( ( was ) => ! was ) }
					>
						<svg
							className="bp-settings-date__icon"
							width="16"
							height="16"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
							strokeLinecap="round"
							strokeLinejoin="round"
							aria-hidden="true"
						>
							<rect x="3" y="4" width="18" height="18" rx="2" />
							<path d="M16 2v4M8 2v4M3 10h18" />
						</svg>
					</button>
				</div>
				{ open && (
					<DatePopover
						// A date that is already over is not on offer: open on today.
						value={ acceptsEndDate( value, today ) ? value : '' }
						min={ today }
						startOfWeek={ getStartOfWeek() }
						reveal={ false }
						onSelect={ ( day ) => {
							take( day );
							setOpen( false );
						} }
						onClose={ () => setOpen( false ) }
					/>
				) }
			</div>
			<div
				className="bp-settings-chips"
				role="group"
				aria-label={ __( 'End date shortcuts', 'better-payment' ) }
			>
				{ endDateShortcuts( today ).map( ( shortcut ) => (
					<button
						key={ shortcut.key }
						type="button"
						className={ `bp-settings-chip${
							shortcut.value === value ? ' is-active' : ''
						}` }
						aria-pressed={ shortcut.value === value }
						data-shortcut={ shortcut.key }
						onClick={ () => take( shortcut.value ) }
					>
						{ shortcut.label }
					</button>
				) ) }
			</div>
			<Collapse open={ refused } className="bp-cb-collapse--flush">
				<p
					id="bp-settings-end-date-refused"
					className="bp-settings-field-error"
					role="alert"
				>
					{ __(
						'Pick today or a later day. To stop donations now, turn off “Accept donations”.',
						'better-payment'
					) }
				</p>
			</Collapse>
			<p className="bp-settings-hint">
				{ __(
					'Donations stop after this day ends (site time). Leave empty for no end date.',
					'better-payment'
				) }
			</p>
		</>
	);
}

/**
 * A goal target: a number field with its own − and + in place of the browser's
 * spin buttons, which look different in every browser and cannot be styled.
 *
 * The buttons and the arrow keys step by whole units and keep the cents (Shift:
 * ten at a time), never below zero (`stepGoal()`). The buttons are not tab
 * stops: the field is, and its arrow keys do the same.
 *
 * @param {Object}   props
 * @param {string}   props.id       Id of the input.
 * @param {*}        props.value    The target.
 * @param {Function} props.onChange Called with the new value.
 * @param {boolean}  props.whole    A count goal: whole numbers.
 * @param {string}   props.prefix     Currency symbol.
 * @param {boolean}  props.showPrefix False for a count goal: the symbol slides shut.
 * @return {JSX.Element} Field.
 */
function GoalNumberField( {
	id,
	value,
	onChange,
	whole = false,
	prefix,
	showPrefix = true,
} ) {
	const step = ( by ) => onChange( stepGoal( value, by, whole ) );

	return (
		<div className="bp-settings-prefix-input bp-settings-number">
			{ /* Always there, so it can slide shut and open: a count goal has no
			     currency. Shut, it is 0 wide and out of the accessibility tree. */ }
			{ prefix && (
				<span
					className={ `bp-settings-prefix-slot${
						showPrefix ? '' : ' is-shut'
					}` }
					aria-hidden={ showPrefix ? undefined : 'true' }
				>
					<span className="bp-settings-prefix-slot__clip">
						<span className="bp-settings-prefix">{ prefix }</span>
					</span>
				</span>
			) }
			<input
				id={ id }
				type="number"
				min="0"
				step={ whole ? '1' : 'any' }
				inputMode={ whole ? 'numeric' : 'decimal' }
				value={ value ?? '' }
				onChange={ ( e ) =>
					onChange( goalInputValue( e.target.value ) )
				}
				onKeyDown={ ( e ) => {
					if ( e.key !== 'ArrowUp' && e.key !== 'ArrowDown' ) {
						return;
					}
					e.preventDefault();
					step(
						( e.key === 'ArrowUp' ? 1 : -1 ) *
							( e.shiftKey ? 10 : 1 )
					);
				} }
				placeholder="0"
			/>
			<span className="bp-settings-number__steps">
				<button
					type="button"
					tabIndex={ -1 }
					className="bp-settings-number__step"
					data-step="down"
					aria-label={ __( 'Decrease', 'better-payment' ) }
					disabled={ ! canStepDown( value ) }
					onClick={ () => step( -1 ) }
				>
					<svg
						width="14"
						height="14"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="2.5"
						strokeLinecap="round"
						aria-hidden="true"
					>
						<path d="M5 12h14" />
					</svg>
				</button>
				<button
					type="button"
					tabIndex={ -1 }
					className="bp-settings-number__step"
					data-step="up"
					aria-label={ __( 'Increase', 'better-payment' ) }
					onClick={ () => step( 1 ) }
				>
					<svg
						width="14"
						height="14"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="2.5"
						strokeLinecap="round"
						aria-hidden="true"
					>
						<path d="M12 5v14M5 12h14" />
					</svg>
				</button>
			</span>
		</div>
	);
}

/**
 * An on/off setting as one row: its name and what it does now on the left, the
 * switch on the right. The whole row is the label, so all of it toggles.
 *
 * @param {Object}   props
 * @param {string}   props.id       Id of the checkbox.
 * @param {string}   props.title    The setting's name.
 * @param {string}   props.hint     What it does in the state it is in.
 * @param {boolean}  props.checked  On.
 * @param {Function} props.onChange Called with the new state.
 * @return {JSX.Element} Row.
 */
function SwitchRow( { id, title, hint, checked, onChange } ) {
	return (
		<label
			className="bp-settings-switch bp-settings-switch-row"
			htmlFor={ id }
		>
			<span className="bp-settings-switch-row__text">
				<span className="bp-settings-switch-row__title">{ title }</span>
				<span className="bp-settings-hint">{ hint }</span>
			</span>
			<span className="bp-cb-switch-wrap">
				<input
					id={ id }
					type="checkbox"
					role="switch"
					checked={ checked }
					onChange={ ( e ) => onChange( e.target.checked ) }
				/>
				<span className="bp-cb-switch-track" />
			</span>
		</label>
	);
}

/**
 * "Message when not taking donations": a textarea as tall as its text. Empty,
 * it shows the default visitors get for the reason the campaign closes.
 *
 * @param {Object}   props
 * @param {string}   props.value       `bpc_closed_message`.
 * @param {string}   props.placeholder The default message.
 * @param {Function} props.onChange    Called with the new text.
 * @return {JSX.Element} Textarea.
 */
function MessageField( { value, placeholder, onChange } ) {
	const ref = useRef( null );

	// As tall as the text, between the minimum and a cap the CSS sets.
	useEffect( () => {
		const el = ref.current;
		if ( ! el ) {
			return;
		}
		el.style.height = 'auto';
		el.style.height = `${ el.scrollHeight + 2 }px`;
	}, [ value ] );

	return (
		<textarea
			ref={ ref }
			id="bp-settings-closed-message"
			rows={ 2 }
			value={ value }
			onChange={ ( e ) => onChange( e.target.value ) }
			placeholder={ placeholder }
		/>
	);
}

const GATEWAY_NAMES = { paypal: 'PayPal', paystack: 'Paystack' };

export default function SettingsTab( {
	meta,
	dispatch,
	currencyLocked = false,
	stats = null,
} ) {
	const update = ( patch ) =>
		dispatch( { type: 'UPDATE_META', payload: patch } );
	const currencySymbol = getCampaignCurrencySymbol();
	const currency = resolveCampaignCurrency( meta );
	const unsupported = unsupportedGateways( currency );
	const closure = settingsClosure( meta, new Date(), stats );
	const isClosed = isClosedManually( meta );
	const countGoal = isCountGoal( meta );

	const today = siteToday();
	const rootRef = useRef( null );

	return (
		<div className="bp-settings-tab" ref={ rootRef }>
			<div
				className={ `bp-settings-status bp-settings-status--${
					closure ? 'closed' : 'open'
				}` }
				role="status"
			>
				<div className="bp-settings-status__line">
					<span className="bp-settings-status__state">
						<span
							className="bp-settings-status__dot"
							aria-hidden="true"
						/>
						{ statusLabel( closure ) }
					</span>
					<span className="bp-settings-status__fact">
						{ goalFact( meta, currency ) }
					</span>
					<span className="bp-settings-status__fact">
						{ endDateFact( meta, today ) }
					</span>
				</div>
				<Collapse open={ !! closure } className="bp-cb-collapse--tight">
					<p className="bp-settings-lifecycle-notice">
						{ closureNotice( closure ) }
					</p>
				</Collapse>
			</div>

			<div className="bp-settings-layout">
				<SectionNav rootRef={ rootRef } />

				<div className="bp-settings-sections">
					<Section
						id="bp-settings-goal"
						title={ __( 'Goal', 'better-payment' ) }
						description={ __(
							'What the campaign is raising, and in which currency.',
							'better-payment'
						) }
					>
						<div className="bp-settings-row bp-settings-row--pair">
							<div className="bp-settings-col">
								<label htmlFor="bp-settings-currency">
									{ __( 'Currency', 'better-payment' ) }
								</label>
								<SearchSelect
									id="bp-settings-currency"
									options={ currencyChoices() }
									value={ currency }
									disabled={ currencyLocked }
									searchLabel={ __(
										'Search currencies',
										'better-payment'
									) }
									emptyText={ __(
										'No currency matches.',
										'better-payment'
									) }
									onChange={ ( code ) =>
										update( { bpc_currency: code } )
									}
								/>
								<p className="bp-settings-hint">
									{ currencyLocked
										? __(
												'This campaign has donations, so its currency can no longer change.',
												'better-payment'
										  )
										: __(
												'The goal and every donation are in this currency. Changing the site currency later does not change it. You can change it until the first donation.',
												'better-payment'
										  ) }
								</p>
								{ unsupported.length > 0 && (
									<p
										className="bp-settings-currency-notice"
										role="status"
									>
										{ sprintf(
											/* translators: 1: gateway names, 2: currency code. */
											__(
												'%1$s cannot take payments in %2$s, so donors cannot pay through it. Choose another currency or another gateway.',
												'better-payment'
											),
											unsupported
												.map(
													( slug ) =>
														GATEWAY_NAMES[ slug ] ??
														slug
												)
												.join( ', ' ),
											currency
										) }
									</p>
								) }
							</div>
							<div className="bp-settings-col">
								<span
									className="bp-settings-label"
									id="bp-settings-goal-type-label"
								>
									{ __( 'Goal Type', 'better-payment' ) }
								</span>
								<SegmentedControl
									id="bp-settings-goal-type"
									labelledBy="bp-settings-goal-type-label"
									options={ goalTypeChoices() }
									value={ goalType( meta ) }
									onChange={ ( type ) =>
										update( { bpc_goal_type: type } )
									}
								/>
								<p className="bp-settings-hint">
									{ __(
										'What the progress bar and the percentage measure. Donors are unique people; donations count every gift.',
										'better-payment'
									) }
								</p>
							</div>
						</div>

						{ /* One field for every goal type: it stays where it is, and
						     only what differs changes (the label, the value, and the
						     currency symbol, which slides in and out). Swapping in a
						     new field per type made it vanish and drop in again. */ }
						<div className="bp-settings-row">
							<div className="bp-settings-col bp-settings-col--full">
								<label
									htmlFor={
										countGoal
											? 'bp-settings-goal-count'
											: 'bp-settings-goal-amount'
									}
								>
									{ countGoal
										? goalCountLabel( meta )
										: __(
												'Campaign Goal Amount',
												'better-payment'
										  ) }
								</label>
								<GoalNumberField
									id={
										countGoal
											? 'bp-settings-goal-count'
											: 'bp-settings-goal-amount'
									}
									whole={ countGoal }
									prefix={ currencySymbol }
									showPrefix={ ! countGoal }
									value={
										countGoal
											? meta?.bpc_goal_count
											: meta?.bpc_goal_amount
									}
									onChange={ ( target ) =>
										update(
											countGoal
												? { bpc_goal_count: target }
												: { bpc_goal_amount: target }
										)
									}
								/>
							</div>
						</div>

						<div className="bp-settings-row">
							<div className="bp-settings-col bp-settings-col--full">
								<SwitchRow
									id="bp-settings-close-on-goal"
									title={ __(
										'Stop taking donations when the goal is reached',
										'better-payment'
									) }
									hint={ closeOnGoalHint( meta ) }
									checked={
										!! Number(
											meta?.bpc_close_on_goal ?? 0
										)
									}
									onChange={ ( on ) =>
										update( {
											bpc_close_on_goal: on ? 1 : 0,
										} )
									}
								/>
							</div>
						</div>
					</Section>

					<Section
						id="bp-settings-availability"
						title={ __( 'Availability', 'better-payment' ) }
						description={ __(
							'When the campaign takes donations, and what visitors read when it does not.',
							'better-payment'
						) }
					>
						<div className="bp-settings-row">
							<div className="bp-settings-col bp-settings-col--full">
								<SwitchRow
									id="bp-settings-accept-donations"
									title={ __(
										'Accept donations',
										'better-payment'
									) }
									hint={ acceptDonationsHint( meta ) }
									checked={ ! isClosed }
									onChange={ ( on ) =>
										update( {
											bpc_status: on
												? 'active'
												: 'closed',
										} )
									}
								/>
							</div>
						</div>

						<div className="bp-settings-row">
							<div className="bp-settings-col bp-settings-col--full">
								<label htmlFor="bp-settings-end-date">
									{ __( 'Ending Date', 'better-payment' ) }
								</label>
								<EndDateField
									value={ meta.bpc_end_date ?? '' }
									onChange={ ( value ) =>
										update( { bpc_end_date: value } )
									}
								/>
							</div>
						</div>

						{ /* The field and the line that stands in for it slide in and
						     out: a switch above decides which one is there. */ }
						<Collapse open={ canStopTakingDonations( meta ) }>
							<div className="bp-settings-row">
								<div className="bp-settings-col bp-settings-col--full">
									<label htmlFor="bp-settings-closed-message">
										{ __(
											'Message when not taking donations',
											'better-payment'
										) }
									</label>
									<MessageField
										value={ meta?.bpc_closed_message ?? '' }
										placeholder={ defaultClosedMessage(
											meta,
											closure
										) }
										onChange={ ( text ) =>
											update( {
												bpc_closed_message: text,
											} )
										}
									/>
									<p className="bp-settings-hint">
										{ __(
											'Shown in place of the Donate Button once the campaign ends or is closed. Leave empty for a default that names the reason.',
											'better-payment'
										) }
									</p>
								</div>
							</div>
						</Collapse>
						<Collapse open={ ! canStopTakingDonations( meta ) }>
							<p
								className="bp-settings-hint"
								id="bp-settings-closed-message-hidden"
							>
								{ __(
									'Nothing stops donations for this campaign yet. Set an ending date, stop at the goal or turn off “Accept donations”, and you can write the message visitors see then.',
									'better-payment'
								) }
							</p>
						</Collapse>
					</Section>

					<Section
						id="bp-settings-appearance"
						className="bp-settings-section--appearance"
						title={ __( 'Appearance', 'better-payment' ) }
						description={ __(
							'The colour behind the whole campaign.',
							'better-payment'
						) }
					>
						<ThemeColors
							meta={ meta }
							dispatch={ dispatch }
							showTitle={ false }
						/>
					</Section>

					<Section
						id="bp-settings-advanced"
						title={ __( 'Advanced', 'better-payment' ) }
						description={ __(
							'For your own stylesheet.',
							'better-payment'
						) }
					>
						<div className="bp-settings-row">
							<div className="bp-settings-col bp-settings-col--full">
								<label htmlFor="bp-settings-css-class">
									{ __(
										'Custom CSS Class',
										'better-payment'
									) }
								</label>
								<input
									id="bp-settings-css-class"
									type="text"
									value={ meta.bpc_css_class || '' }
									onChange={ ( e ) =>
										update( {
											bpc_css_class: e.target.value,
										} )
									}
									placeholder="my-campaign-class"
								/>
								<p className="bp-settings-hint">
									{ __(
										'Added to the campaign wrapper. Separate several classes with a space.',
										'better-payment'
									) }
								</p>
							</div>
						</div>
					</Section>
				</div>
			</div>
		</div>
	);
}
