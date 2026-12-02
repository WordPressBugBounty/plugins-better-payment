/**
 * Stand-in for `react/jsx-runtime` and `react/jsx-dev-runtime`.
 *
 * Every webpack config aliases both module names to this file, so no bundle
 * carries its own copy of React's JSX runtime. The real runtime creates
 * elements itself, in the shape of the React version it was published with, and
 * reads that version's private internals from `window.React`. A copy from
 * React 18 inside a bundle therefore stops working when WordPress loads
 * React 19, and Plugin Check reports it as `inlined_react_jsx_runtime`.
 *
 * This file creates nothing itself. It passes each call to
 * `React.createElement` on the React that WordPress loads (`react` is an
 * external in every config), which is public API in React 18 and React 19.
 *
 * Our own JSX does not come through here: it compiles to
 * `React.createElement` directly (classic runtime). Only npm packages that
 * were published already compiled against the automatic runtime import this
 * module.
 *
 * WordPress 6.6+ has a `react-jsx-runtime` script, and loading that instead
 * would also work. The plugin supports WordPress 6.0, which does not have it.
 */
import { createElement, Fragment } from 'react';

/**
 * `key` arrives as its own argument in the automatic runtime; `createElement`
 * reads it from the props.
 *
 * @param {Object|null} props Props the caller passed, children included.
 * @param {*}           key   The element key, or undefined.
 * @return {Object|null} Props for `createElement`.
 */
const withKey = ( props, key ) =>
	key === undefined ? props : { ...props, key };

/**
 * An element with zero or one child, or with children built at run time.
 *
 * @param {*}           type  Component or tag name.
 * @param {Object|null} props Props, children included.
 * @param {*}           key   The element key, or undefined.
 * @return {Object} A React element.
 */
export function jsx( type, props, key ) {
	return createElement( type, withKey( props, key ) );
}

/**
 * An element whose children were written out one by one in the source.
 *
 * The children are passed as separate arguments. `createElement` would
 * otherwise treat the array as a list and warn that its items have no key.
 *
 * @param {*}           type  Component or tag name.
 * @param {Object|null} props Props, children included.
 * @param {*}           key   The element key, or undefined.
 * @return {Object} A React element.
 */
export function jsxs( type, props, key ) {
	const children = props?.children;

	if ( Array.isArray( children ) ) {
		return createElement( type, withKey( props, key ), ...children );
	}

	return createElement( type, withKey( props, key ) );
}

/**
 * The development runtime's entry point. Its fourth argument says whether the
 * children are static, which is the difference between `jsx` and `jsxs`.
 *
 * @param {*}           type             Component or tag name.
 * @param {Object|null} props            Props, children included.
 * @param {*}           key              The element key, or undefined.
 * @param {boolean}     isStaticChildren Whether the children were written out.
 * @return {Object} A React element.
 */
export function jsxDEV( type, props, key, isStaticChildren ) {
	return isStaticChildren
		? jsxs( type, props, key )
		: jsx( type, props, key );
}

export { Fragment };
