export class Paginated<T> {
    constructor(
        readonly total: number,
        readonly items: T[],
    ) { }
}
