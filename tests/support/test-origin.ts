/** Browser mocks follow the dedicated test server; never borrow another checkout's origin. */
export const testOrigin = process.env.STAGING_URL ? new URL(process.env.STAGING_URL).origin : `http://127.0.0.1:${process.env.RAVU_TEST_PORT ?? '4173'}`;
