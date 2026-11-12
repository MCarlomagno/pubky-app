import Dexie, { type Table } from 'dexie';
import { type AwardCommand, type AwardSnapshot } from '@/libs/awards/awards';

interface PendingAward {
  user: string;
  command: AwardCommand;
  stage: 'command' | 'mirror';
  snapshot?: AwardSnapshot;
}
class AwardsDatabase extends Dexie {
  snapshots!: Table<{ user: string; snapshot: AwardSnapshot; generation?: number }, string>;
  pending!: Table<PendingAward, string>;
  constructor() {
    super('arena-awards-v1');
    this.version(1).stores({ snapshots: '&user', pending: '&user' });
  }
}
const db = new AwardsDatabase();
export class AwardModel {
  static async get(user: string) {
    return (await db.snapshots.get(user))?.snapshot;
  }
  static async generation(user: string) {
    return (await db.snapshots.get(user))?.generation ?? 0;
  }
  static async save(user: string, snapshot: AwardSnapshot, expectedGeneration?: number) {
    return db.transaction('rw', db.snapshots, async () => {
      const current = await db.snapshots.get(user);
      const generation = current?.generation ?? 0;
      // A response started before a newer local save must not roll it back,
      // including changes (seen/check/recognize) that do not advance revision.
      if (
        current &&
        ((expectedGeneration !== undefined && generation !== expectedGeneration) ||
          current.snapshot.revision > snapshot.revision)
      )
        return current.snapshot;
      await db.snapshots.put({ user, snapshot, generation: generation + 1 });
      return snapshot;
    });
  }
  static async pending(user: string) {
    return db.pending.get(user);
  }
  static async claim(entry: PendingAward) {
    await db.pending.add(entry);
  }
  static async queue(entry: PendingAward) {
    return db.transaction('rw', db.pending, async () => {
      if ((await db.pending.get(entry.user))?.command.id !== entry.command.id) return false;
      await db.pending.put(entry);
      return true;
    });
  }
  static async done(user: string, commandId: string) {
    return db.transaction('rw', db.pending, async () => {
      if ((await db.pending.get(user))?.command.id !== commandId) return false;
      await db.pending.delete(user);
      return true;
    });
  }
}
