import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { DemoNotice } from '../src/components/DemoNotice';

test('the demo notice says exactly what was agreed', () => {
  expect(renderToStaticMarkup(createElement(DemoNotice))).toBe(
    '<p class="demo-notice" role="note">Demo website for a portfolio, not connected to any company shown. '
    + 'Rates and fees may be wrong or out of date: check with the provider. Not financial advice.</p>',
  );
});
