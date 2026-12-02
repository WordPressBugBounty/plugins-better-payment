/**
 * The date-range popups' two typed-date boxes.
 *
 * They are react-date-range's own inputs and tell the popup nothing about themselves: a typed
 * date arrives as one more "selection changed", like a click on a day. Two things the popup needs
 * to know are read off the page instead.
 *
 * - **That a change was typed, and in which box.** The library applies a typed date on Enter and
 *   on blur, inside that same event. `typedBoxOf()` names the box from the event, in the capture
 *   phase, so the popup knows before the change reaches it. A change that was not typed and is no
 *   preset is a click on a day.
 * - **That a typed date could not be read.** The library adds a warning sign to the box and
 *   never takes it away: the box stayed marked after the next good pick. `useTypedDateWarning()`
 *   raises a flag when the sign is added and the popup lowers it on the next change.
 */
import { useCallback, useEffect, useState } from '@wordpress/element';

/** A typed-date box of the picker. */
const BOX = '.rdrDateDisplayItem input';

/**
 * Whether an element is one of the picker's typed-date boxes.
 *
 * @param {Element|null} element An element.
 * @return {boolean} True for a typed-date box.
 */
export const isTypedBox = ( element ) => !! element?.matches?.( BOX );

/**
 * Whether an event is Tab (or Shift+Tab) pressed in a typed-date box: the focus
 * is about to leave it by keyboard.
 *
 * @param {Event} event A `keydown`, as it passes the popup.
 * @return {boolean} True for Tab in a typed-date box.
 */
export const isTabOutOfBox = ( event ) =>
	event?.type === 'keydown' &&
	event.key === 'Tab' &&
	isTypedBox( event.target );

/**
 * Which typed-date box an event applies a date from.
 *
 * @param {Event} event A `keydown` or a `blur` / `focusout`, as it passes the popup.
 * @return {number} 0 for the start box, 1 for the end box, -1 when the event applies none.
 */
export const typedBoxOf = ( event ) => {
	const target = event?.target;
	if ( ! target?.matches?.( BOX ) ) {
		return -1;
	}
	if ( event.type === 'keydown' && event.key !== 'Enter' ) {
		return -1;
	}
	const boxes = Array.from(
		target.closest( '.rdrDateDisplay' )?.querySelectorAll( BOX ) ?? []
	);
	return boxes.indexOf( target );
};

/**
 * Whether the focus left a filter (its button and popup) for something else.
 *
 * @param {Element|null} filter  The filter's outer element.
 * @param {Element|null} focused What took the focus (`relatedTarget`); null when nothing did
 *                               (a click on the page, another window).
 * @return {boolean} True when the focus is now outside the filter.
 */
export const leftTheFilter = ( filter, focused ) =>
	!! filter && !! focused && ! filter.contains( focused );

/**
 * The popup's note of which typed-date box a change is being applied from.
 *
 * The library applies a typed date on Enter and on blur, inside that event, so
 * the note is made as the event comes down (capture) and is good for that event
 * only: it is dropped when the same event reaches the window, after the library
 * has had its turn. No timer is involved. A timer was tried first, and a burst
 * of key presses ran before it fired: the note outlived its event and the next
 * pick was taken for a typed date.
 *
 * It also sees Tab take the focus out of the boxes with nothing typed, and says
 * so (`onLeftByTab`): the popup then makes the next pick the range's start (see
 * resetRangeFocus() in calendarNavigator.js).
 *
 * @param {Object}   [options]
 * @param {Function} [options.onLeftByTab] Called when Tab left the boxes and nothing was typed.
 * @param {Object}   [options.target]      Where the event ends its way up; the window.
 * @return {{note: Function, take: Function, forget: Function}} `note( event )` for the popup's
 *         `onKeyDownCapture` and `onBlurCapture`; `take()` in its change handler, the box (0 or
 *         1) or -1; `forget()` for its `onMouseDownCapture`.
 */
export const createTypedNote = ( { onLeftByTab, target } = {} ) => {
	let box = null;
	let tabbing = false;

	const forget = () => {
		box = null;
		tabbing = false;
	};

	const note = ( event ) => {
		// A new event: an older note is void.
		box = null;
		if ( event?.type === 'keydown' ) {
			tabbing = isTabOutOfBox( event );
		}
		const index = typedBoxOf( event );
		if ( index < 0 ) {
			return;
		}
		box = index;
		const native = event.nativeEvent ?? event;
		const end = target ?? ( typeof window !== 'undefined' ? window : null );
		end?.addEventListener(
			native.type,
			( finished ) => {
				// Still here: the library applied nothing from this event.
				if (
					box !== null &&
					tabbing &&
					! isTypedBox( finished?.relatedTarget )
				) {
					onLeftByTab?.();
				}
				if ( native.type !== 'keydown' ) {
					tabbing = false;
				}
				box = null;
			},
			{ once: true }
		);
	};

	const take = () => {
		const taken = box ?? -1;
		box = null;
		return taken;
	};

	return { note, take, forget };
};

/**
 * Whether a typed-date box of an open popup holds a date that could not be read.
 *
 * @param {{current: Element|null}} popupRef The popup.
 * @param {boolean}                 isOpen   Whether it is open.
 * @return {[boolean, Function]} The flag, and how to lower it.
 */
export const useTypedDateWarning = ( popupRef, isOpen ) => {
	const [ unread, setUnread ] = useState( false );

	useEffect( () => {
		const popup = popupRef.current;
		if ( ! isOpen || ! popup || typeof MutationObserver === 'undefined' ) {
			setUnread( false );
			return undefined;
		}
		const observer = new MutationObserver( ( records ) => {
			const added = records.some( ( record ) =>
				Array.from( record.addedNodes ).some(
					( node ) =>
						node.nodeType === 1 &&
						( node.matches( '.rdrWarning' ) ||
							node.querySelector( '.rdrWarning' ) )
				)
			);
			if ( added ) {
				setUnread( true );
			}
		} );
		observer.observe( popup, { childList: true, subtree: true } );
		return () => observer.disconnect();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ isOpen ] );

	const clear = useCallback( () => setUnread( false ), [] );

	return [ unread, clear ];
};
