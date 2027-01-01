import { AwsClient } from 'aws4fetch'
import { CLIENT_ID, IDENTITY_POOL_ID, REGION, USER_POOL_ID } from './config'

const IDP = `https://cognito-idp.${REGION}.amazonaws.com/`
const CI = `https://cognito-identity.${REGION}.amazonaws.com/`
const KEY = 'nido-auth'

export class CloudError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export async function awsJson(url: string, target: string, body: unknown, version = '1.1', client?: AwsClient) {
  const init = { method: 'POST', headers: { 'Content-Type': `application/x-amz-json-${version}`, 'X-Amz-Target': target }, body: JSON.stringify(body) }
  let res: Response
  try {
    res = await (client ? client.fetch(url, init) : fetch(url, init))
  } catch {
    throw new CloudError('Network', 'Sin conexión')
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new CloudError(String(json.__type ?? 'Error').split('#').pop()!, json.message ?? json.Message ?? 'Error')
  return json
}

interface Session {
  email: string
  refreshToken: string
  identityId?: string
}
export const getSession = (): Session | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}
const saveSession = (s: Session | null) => (s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY))

let idToken: { token: string; exp: number } | null = null
let aws: { client: AwsClient; exp: number } | null = null
let pending: { session: string; user: string; email: string } | null = null

const setTokens = (email: string, r: { IdToken: string; RefreshToken?: string; ExpiresIn: number }) => {
  idToken = { token: r.IdToken, exp: Date.now() + r.ExpiresIn * 1000 }
  if (r.RefreshToken) saveSession({ email, refreshToken: r.RefreshToken })
}

/** Devuelve 'new-password' si es el primer ingreso y hay que elegir clave definitiva. */
export async function signIn(email: string, password: string): Promise<'ok' | 'new-password'> {
  email = email.trim().toLowerCase()
  const r = await awsJson(IDP, 'AWSCognitoIdentityProviderService.InitiateAuth', { AuthFlow: 'USER_PASSWORD_AUTH', ClientId: CLIENT_ID, AuthParameters: { USERNAME: email, PASSWORD: password } })
  if (r.ChallengeName === 'NEW_PASSWORD_REQUIRED') {
    pending = { session: r.Session, user: r.ChallengeParameters?.USER_ID_FOR_SRP ?? email, email }
    return 'new-password'
  }
  if (!r.AuthenticationResult) throw new CloudError('Challenge', 'Este ingreso pide un paso que Nido aún no maneja')
  setTokens(email, r.AuthenticationResult)
  return 'ok'
}
export async function setNewPassword(password: string) {
  if (!pending) throw new CloudError('NoSession', 'Vuelve a ingresar')
  const r = await awsJson(IDP, 'AWSCognitoIdentityProviderService.RespondToAuthChallenge', { ChallengeName: 'NEW_PASSWORD_REQUIRED', ClientId: CLIENT_ID, Session: pending.session, ChallengeResponses: { USERNAME: pending.user, NEW_PASSWORD: password } })
  setTokens(pending.email, r.AuthenticationResult)
  pending = null
}
export const forgotPassword = (email: string) => awsJson(IDP, 'AWSCognitoIdentityProviderService.ForgotPassword', { ClientId: CLIENT_ID, Username: email.trim().toLowerCase() })
export const confirmForgot = (email: string, code: string, password: string) =>
  awsJson(IDP, 'AWSCognitoIdentityProviderService.ConfirmForgotPassword', { ClientId: CLIENT_ID, Username: email.trim().toLowerCase(), ConfirmationCode: code.trim(), Password: password })

export function signOut() {
  saveSession(null)
  idToken = aws = pending = null
}

async function token(): Promise<string> {
  if (idToken && idToken.exp - Date.now() > 120_000) return idToken.token
  const s = getSession()
  if (!s) throw new CloudError('NotAuthorizedException', 'Sin sesión')
  const r = await awsJson(IDP, 'AWSCognitoIdentityProviderService.InitiateAuth', { AuthFlow: 'REFRESH_TOKEN_AUTH', ClientId: CLIENT_ID, AuthParameters: { REFRESH_TOKEN: s.refreshToken } })
  setTokens(s.email, r.AuthenticationResult)
  return idToken!.token
}

/** Cliente firmado con credenciales temporales (1 h) que solo alcanzan la tabla del hogar. */
export async function awsClient(): Promise<AwsClient> {
  if (aws && aws.exp - Date.now() > 120_000) return aws.client
  const Logins = { [`cognito-idp.${REGION}.amazonaws.com/${USER_POOL_ID}`]: await token() }
  const s = getSession()!
  if (!s.identityId) {
    s.identityId = (await awsJson(CI, 'AWSCognitoIdentityService.GetId', { IdentityPoolId: IDENTITY_POOL_ID, Logins })).IdentityId
    saveSession(s)
  }
  const c = (await awsJson(CI, 'AWSCognitoIdentityService.GetCredentialsForIdentity', { IdentityId: s.identityId, Logins })).Credentials
  aws = { client: new AwsClient({ accessKeyId: c.AccessKeyId, secretAccessKey: c.SecretKey, sessionToken: c.SessionToken, region: REGION, service: 'dynamodb' }), exp: c.Expiration * 1000 }
  return aws.client
}
