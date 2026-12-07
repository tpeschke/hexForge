export interface Request {
    app: App,
    user?: User | null | undefined,
    status: Function
}

export interface BasicParamsRequest extends Request {
    params: Parameters
}

interface App {
    get: Function
}

interface Parameters {
    beastId: any
    id: number,
    beastid: string,
}

export interface User {
    id: number,
    patreon?: number,
    email?: string
}

export interface Response {
    get: Function,
    send: Function,
    sendFile: Function
}

export interface Error {
    message: string
}

export interface Profile {
    displayName: string,
    user_id: string,
    emails: {value: string}[]
}