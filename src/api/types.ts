export type JwtAuth = {
    email: string;
    password: string;
};

export type NewUser = {
    email: string;
    firstname: string;
    lastname: string;
    password: string;
};

export type Label = {
    id: number;
    title: string;
    color: string;
};

export type Role = 'owner' | 'editor' | 'viewer';

export type MapInfo = {
    id: number;
    starred: boolean;
    title: string;
    labels: Label[];
    createdBy: string;
    creationTime: string;
    lastModificationBy: string;
    lastModificationTime: string;
    description: string;
    public: boolean;
    role: Role;
};

export type BasicMapInfo = {
    title: string;
    description?: string;
};

export type ImportMapInfo = {
    title: string;
    description?: string;
    contentType?: string;
    content?: ArrayBuffer | string | null;
};

export type AccountInfo = {
    firstname: string;
    lastname: string;
    email: string;
    authenticationType?: string;
    isAdmin?: boolean;
};

export type FieldErrors = Record<string, string>;

export type ErrorInfo = {
    msg?: string;
    fields?: FieldErrors;
};

export type LoginErrorInfo = ErrorInfo & {
    code?: number;
};

export type ForgotPasswordAction = 'EMAIL_SENT' | 'OAUTH2_USER';

export type ForgotPasswordResult = {
    action: ForgotPasswordAction;
};
