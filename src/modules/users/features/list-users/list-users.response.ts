export type ListUsersItem = {
    id: string;
    email: string;
    displayName: string;
    createdAt: Date;
};

export type ListUsersResponse = {
    items: ListUsersItem[];
    total: number;
};
