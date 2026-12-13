import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import SegmentedControl from './SegmentedControl';
import Collapse from './Collapse';
import DatePopover from '../ai/DatePopover';
import { currentSection } from '../utils/settingsStatus';

/**
 * The building blocks of a builder page of cards: the Settings tab is made of them, and a
 * tab an add-on adds (utils/builderHooks.js → builderTabs) gets the same ones as `ui`.
 *
 *   Page         — the page: a status strip, then a section nav beside the cards.
 *   StatusStrip  — what holds now, as a state and a few facts.
 *   SectionNav   — one button per card; it follows the scroll.
 *   Section      — one card.
 *   SwitchRow    — an on/off setting: a title, a hint and a switch.
 *
 * Every block here is one the Settings tab itself draws (a test holds the kit to that),
 * so the kit can only ever be what the free builder already is.
 */

// The line a section's top must reach to count as the one being read.
const READING_LINE = 96;
// Space kept above a card the nav scrolled to.
const CARD_GAP = 16;

/** The scrolling view of a builder tab: the Settings tab's own, or an add-on tab's. */
export const SCROLL_VIEW = '.bp-cb-settings-view, .bp-cb-addon-view';

/**
 * A page of cards.
 *
 * @param {Object}      props
 * @param {Object}      props.rootRef   Ref set on the page's root element; the nav reads it.
 * @param {string}      props.className Extra class on the root.
 * @param {JSX.Element} props.status    The status strip.
 * @param {JSX.Element} props.nav       The section nav.
 * @param {JSX.Element} props.children  The cards.
 * @return {JSX.Element} Page.
 */
export function Page( { rootRef, className = '', status, nav, children } ) {
	return (
		<div
			className={ `bp-settings-tab ${ className }`.trim() }
			ref={ rootRef }
		>
			{ status }

			<div className="bp-settings-layout">
				{ nav }

				<div className="bp-settings-sections">{ children }</div>
			</div>
		</div>
	);
}

/**
 * The strip at the top of a page: a state with a dot, then facts.
 *
 * @param {Object}        props
 * @param {string}        props.tone     `open` (green) or `closed` (red).
 * @param {string}        props.state    The state, in words.
 * @param {Array<string>} props.facts    Facts beside it; an empty one is left out.
 * @param {JSX.Element}   props.children Anything under the line (the reason for a state).
 * @return {JSX.Element} Strip.
 */
export function StatusStrip( { tone = 'open', state, facts = [], children } ) {
	return (
		<div
			className={ `bp-settings-status bp-settings-status--${
				'closed' === tone ? 'closed' : 'open'
			}` }
			role="status"
		>
			<div className="bp-settings-status__line">
				<span className="bp-settings-status__state">
					<span
						className="bp-settings-status__dot"
						aria-hidden="true"
					/>
					{ state }
				</span>
				{ facts.filter( Boolean ).map( ( fact, index ) => (
					<span key={ index } className="bp-settings-status__fact">
						{ fact }
					</span>
				) ) }
			</div>
			{ children }
		</div>
	);
}

/**
 * One card of a page.
 *
 * @param {Object}      props
 * @param {string}      props.id          Anchor id; the nav scrolls to it.
 * @param {string}      props.title       Heading.
 * @param {string}      props.description One line under the heading.
 * @param {string}      props.className   Extra class.
 * @param {JSX.Element} props.children    Fields.
 * @return {JSX.Element} Card.
 */
export function Section( {
	id,
	title,
	description,
	className = '',
	children,
} ) {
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
 * @param {Object}                             props
 * @param {Object}                             props.rootRef  Ref of the page's root element.
 * @param {Array<{id: string, label: string}>} props.sections The cards, in page order.
 * @param {string}                             props.label    Accessible name of the nav.
 * @return {JSX.Element|null} Nav; nothing without a section.
 */
export function SectionNav( { rootRef, sections, label } ) {
	const list = Array.isArray( sections ) ? sections : [];
	// The ids as one string: a new array of the same sections is not a new list.
	const ids = list.map( ( { id } ) => id ).join( ' ' );
	const [ active, setActive ] = useState( list[ 0 ]?.id ?? '' );
	// The card a click chose. It stays marked while the view glides there: at
	// the end of the page a short card never reaches the reading line, and the
	// scroll would mark the last card instead of the one that was clicked.
	const pinned = useRef( '' );

	useEffect( () => {
		const root = rootRef.current;
		const view = root?.closest( SCROLL_VIEW );
		if ( ! root || ! view || ! ids ) {
			return undefined;
		}

		let frame = 0;
		const measure = () => {
			frame = 0;
			if ( pinned.current ) {
				return;
			}
			const viewTop = view.getBoundingClientRect().top;
			const tops = ids
				.split( ' ' )
				.map( ( id ) => {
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
	}, [ rootRef, ids ] );

	const goTo = ( id ) => {
		const el = rootRef.current?.querySelector( `#${ id }` );
		const view = rootRef.current?.closest( SCROLL_VIEW );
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

	if ( ! list.length ) {
		return null;
	}

	return (
		<nav
			className="bp-settings-nav"
			aria-label={ label ?? __( 'Sections', 'better-payment' ) }
		>
			{ list.map( ( section ) => (
				<button
					key={ section.id }
					type="button"
					className={ `bp-settings-nav__item${
						active === section.id ? ' is-active' : ''
					}` }
					aria-current={ active === section.id ? 'true' : undefined }
					onClick={ () => goTo( section.id ) }
				>
					{ section.label }
				</button>
			) ) }
		</nav>
	);
}

/**
 * An on/off setting as one row: the whole row is the label of its switch.
 *
 * @param {Object}   props
 * @param {string}   props.id       Id of the switch.
 * @param {string}   props.title    What the switch does.
 * @param {string}   props.hint     What its current state means.
 * @param {boolean}  props.checked  Whether it is on.
 * @param {boolean}  props.disabled Whether it can be changed now.
 * @param {Function} props.onChange Called with the new state.
 * @return {JSX.Element} Row.
 */
export function SwitchRow( {
	id,
	title,
	hint,
	checked,
	disabled = false,
	onChange,
} ) {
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
					disabled={ disabled }
					onChange={ ( e ) => onChange( e.target.checked ) }
				/>
				<span className="bp-cb-switch-track" />
			</span>
		</label>
	);
}

/**
 * What an add-on's tab is given as `ui`: the blocks above, with the three controls the
 * Settings tab draws beside them.
 */
export const builderUi = {
	Page,
	StatusStrip,
	SectionNav,
	Section,
	SwitchRow,
	SegmentedControl,
	Collapse,
	DatePopover,
};
