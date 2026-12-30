import WebJwtTokenConfig from '@webapp/classes/jwt-token-config';
import { tokenStore } from '../auth/tokenStore';

/** The web app keeps the token in a cookie. A WebView has none for the address of the app. */
class JwtTokenConfig extends WebJwtTokenConfig {
    static override storeToken(token: string): void {
        tokenStore.set(token);
    }

    static override retreiveToken(): string | undefined {
        return tokenStore.get();
    }

    static override removeToken(): void {
        tokenStore.clear();
    }
}

export default JwtTokenConfig;
