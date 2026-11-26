export interface ListUsersItem {
    id: string;
    email: string;
    displayName: string;
    createdAt: Date;
}

export interface ListUsersResponse {
    items: ListUsersItem[];
    total: number;
}
