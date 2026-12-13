import { useEffect, useRef, useState } from '@wordpress/element';

// A little longer than the CSS transition, for a browser that never fires
// `transitionend` (a hidden tab, an interrupted transition).
const FALLBACK_MS = 320;

/**
 * Whether the reader asked for no motion.
 *
 * @return {boolean} True with `prefers-reduced-motion: reduce`.
 */
function prefersCalm() {
	return (
		typeof window !== 'undefined' &&
		!! window.matchMedia?.( '(prefers-reduced-motion: reduce)' )?.matches
	);
}

/**
 * Content that slides open and shut instead of appearing and vanishing.
 *
 * `open` decides whether the content is there. Opening mounts it collapsed and
 * lets it grow; closing lets it shrink and unmounts it once it has, so nothing
 * hidden stays in the page (or in the tab order). The height is animated with
 * a grid row going from `0fr` to `1fr`, which needs no measured height.
 *
 * While it moves the content is clipped; once open it is not, so a focus ring
 * or a dropdown inside is never cut off. With `prefers-reduced-motion` there
 * is no movement: it is simply there or not.
 *
 * @param {Object}      props
 * @param {boolean}     props.open      Whether the content shows.
 * @param {string}      props.className Extra class on the wrapper.
 * @param {JSX.Element} props.children  The content.
 * @return {JSX.Element|null} The wrapper, or nothing while closed.
 */
export default function Collapse( { open, className = '', children } ) {
	// closed → entering → open → leaving → closed.
	const [ phase, setPhase ] = useState( open ? 'open' : 'closed' );
	const node = useRef( null );
	// What it showed last, kept on screen while it closes: by then the parent
	// may already render something else, or nothing.
	const last = useRef( children );
	if ( open ) {
		last.current = children;
	}

	useEffect( () => {
		if ( open && ( phase === 'closed' || phase === 'leaving' ) ) {
			setPhase( prefersCalm() ? 'open' : 'entering' );
		} else if ( ! open && ( phase === 'open' || phase === 'entering' ) ) {
			setPhase( prefersCalm() ? 'closed' : 'leaving' );
		}
	}, [ open, phase ] );

	useEffect( () => {
		if ( phase !== 'entering' && phase !== 'leaving' ) {
			return undefined;
		}
		const settle = () =>
			setPhase( ( now ) => {
				if ( now === 'entering' ) {
					return 'open';
				}
				return now === 'leaving' ? 'closed' : now;
			} );

		let frame = 0;
		if ( phase === 'entering' ) {
			// Laid out collapsed first, then told to open: that is the transition.
			// A click's effects run before the browser has drawn anything, so the
			// frame alone does not promise a collapsed start: reading the height
			// makes the browser work it out, and the content then grows from there.
			frame = window.requestAnimationFrame( () => {
				const el = node.current;
				if ( el ) {
					void el.offsetHeight;
					el.classList.add( 'is-open' );
				}
			} );
		}
		const el = node.current;
		const onEnd = ( event ) => {
			if (
				event.target === el &&
				event.propertyName === 'grid-template-rows'
			) {
				settle();
			}
		};
		el?.addEventListener( 'transitionend', onEnd );
		const timer = window.setTimeout( settle, FALLBACK_MS );

		return () => {
			window.cancelAnimationFrame( frame );
			el?.removeEventListener( 'transitionend', onEnd );
			window.clearTimeout( timer );
		};
	}, [ phase ] );

	if ( phase === 'closed' ) {
		return null;
	}

	return (
		<div
			ref={ node }
			className={ `bp-cb-collapse${
				phase === 'open' ? ' is-open is-settled' : ''
			}${ className ? ` ${ className }` : '' }` }
			data-phase={ phase }
			aria-hidden={ phase === 'leaving' ? 'true' : undefined }
		>
			<div className="bp-cb-collapse__inner">
				{ open ? children : last.current }
			</div>
		</div>
	);
}
