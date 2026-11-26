# mini-nest

A modular monolith. Its first bounded context, Users, owns the accounts that operators provision.

## Users

**User**:
An account identified by a unique email, with a display name.
_Avoid_: Account, member, customer

**Provision**:
An operator creating a User. The person behind the account does not sign themselves up.
_Avoid_: Register, sign up, create

**Deleted User**:
A User that has been removed. It is kept on record but is hidden from every normal read.
_Avoid_: Archived, inactive, purged
