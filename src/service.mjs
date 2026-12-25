import {
  users,
  blank,
  HttpError,
  titleOf,
  contentOf,
  importText,
} from './domain.mjs';

export class DocumentService {
  constructor(repo, userRepository = null) {
    this.repo = repo;
    this.userRepository = userRepository;
  }

  async list(user) {
    return this.repo.list(
        user,
        Boolean(this.userRepository)
    );
  }

  async get(id, user) {
    const doc = await this.repo.accessible(id, user, Boolean(this.userRepository));

    if (!doc) {
      throw new HttpError(
        404,
        'Document not found or no longer shared with you.'
      );
    }

    const permissions =
      this.userRepository && doc.owner_id !== user
          ? []
          : await this.repo.shares(
              id,
              Boolean(this.userRepository)
          );

    return {
      ...doc,
      content: JSON.parse(doc.content),
      shared_with: permissions.map(
        (permission) => permission.user_id
      ),
      share_permissions: permissions,
    };
  }

  async create(user, input) {
    const time = new Date().toISOString();

    const doc = {
      id: crypto.randomUUID(),
      owner_id: user,

      title: titleOf(
        input.title ?? 'Untitled document'
      ),

      content:
        input.text === undefined
          ? blank
          : contentOf(importText(input.text)),

      created_at: time,
      updated_at: time,
    };

    await this.repo.insert(doc);

    return this.get(doc.id, user);
  }

  async save(id, user, input) {
    const doc = await this.get(id, user);

    if (doc.access_role === 'viewer') {
      throw new HttpError(
        403,
        'You have view-only access to this document.'
      );
    }

    if (
      !Number.isInteger(input.revision) ||
      input.revision < 1
    ) {
      throw new HttpError(
        400,
        'Invalid revision.'
      );
    }

    const title = titleOf(input.title);
    const content = contentOf(input.content);

    const updated = await this.repo.update(
      id,
      user,
      input.revision,
      title,
      content,
      new Date().toISOString()
    );

    if (doc.revision !== input.revision || !updated) {
      const latest = await this.get(id, user);

      if (latest.access_role === 'viewer') {
        throw new HttpError(
          403,
          'You have view-only access to this document.'
        );
      }

      throw new HttpError(
        409,
        'A newer version exists. Copy your local changes and reopen the document before editing again.'
      );
    }

    return this.get(id, user);
  }

  async resolveShareTarget(target, user, grant) {
    if (this.userRepository) {
        let recipient;

        if (grant) {
            const email = typeof target === 'string'
                ? target.trim().toLowerCase()
                : '';

            if (!email || email.length > 254) {
                throw new HttpError(
                    400,
                    'Enter a valid email address.'
                );
            }

            recipient =
                await this.userRepository.findByEmail(email);

        } else {
            if (typeof target !== 'string' || !target) {
                throw new HttpError(
                    400,
                    'Invalid user ID.'
                );
            }

            recipient =
                await this.userRepository.findById(target);
        }

        if (!recipient || recipient.id === user) {
            throw new HttpError(
                400,
                'Choose another registered user.'
            );
        }

        return recipient.id;
    }

    // Compatibility with the original assessment demo.
    if (
        target === user ||
        !users.some((u) => u.id === target)
    ) {
        throw new HttpError(
            400,
            'Choose another demo user.'
        );
    }

    return target;
  }

  async share(id, user, target, grant, role) {
    const doc = await this.get(id, user);

    if (doc.owner_id !== user) {
        throw new HttpError(
            403,
            'Only the owner can manage sharing.'
        );
    }

    const targetId = await this.resolveShareTarget(
        target,
        user,
        grant
    );

    if (grant) {
        const selectedRole = role === undefined
            ? (this.userRepository ? 'viewer' : 'editor')
            : role;

        if (!['viewer', 'editor'].includes(selectedRole)) {
            throw new HttpError(
                400,
                'Choose Viewer or Editor access.'
            );
        }

        await this.repo.grant(
            id,
            targetId,
            selectedRole
        );

    } else {
        await this.repo.revoke(id, targetId);
    }

    return this.get(id, user);
  }
}