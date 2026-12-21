// getattrlist(2) reports access errors directly. Unlike ls output it also
// distinguishes an empty extended-security attribute from an unreadable one.
// Use the macOS system scripting bridge without requiring Xcode on the host.
import { execFileSync } from "node:child_process";
const querySecurity = `
ObjC.import("Foundation");
ObjC.bindFunction("getattrlist", ["int", ["string", "void *", "void *", "unsigned long", "unsigned int"]]);
ObjC.bindFunction("mbr_uid_to_uuid", ["int", ["unsigned int", "void *"]]);
function run(argv) {
  function attr(query, size) {
    const request = $.NSData.alloc.initWithBase64EncodedStringOptions(query, 0);
    const result = $.NSMutableData.dataWithLength(size);
    if ($.getattrlist(argv[0], request.bytes, result.mutableBytes, size, 0) !== 0)
      throw Error("cannot read mailbox security attributes");
    return ObjC.unwrap(result.base64EncodedStringWithOptions(0));
  }
  const owner = $.NSMutableData.dataWithLength(16);
  if ($.mbr_uid_to_uuid(Number(argv[3]), owner.mutableBytes) !== 0) throw Error("cannot resolve mailbox UID");
  return JSON.stringify([attr(argv[1], 8), attr(argv[2], 8192), ObjC.unwrap(owner.base64EncodedStringWithOptions(0))]);
}`;
function attrlist(common, volume) {
    const request = Buffer.alloc(24);
    request.writeUInt16LE(5); // ATTR_BIT_MAP_COUNT
    request.writeUInt32LE(common, 4);
    request.writeUInt32LE(volume, 8);
    return request.toString("base64");
}
export function assertSafeDarwinMailbox(dir, uid, mailbox) {
    const reply = execFileSync("/usr/bin/osascript", [
        "-l",
        "JavaScript",
        "-e",
        querySecurity,
        dir,
        attrlist(0, 0x80004000), // ATTR_VOL_INFO | ATTR_VOL_MOUNTFLAGS
        attrlist(0x00400000, 0), // ATTR_CMN_EXTENDED_SECURITY
        String(uid),
    ], { encoding: "utf8", env: { LC_ALL: "C" } });
    const [mount, security, owner] = JSON.parse(reply).map((value) => Buffer.from(value, "base64"));
    if (mount.readUInt32LE(0) !== 8 || (mount.readUInt32LE(4) & 0x00200000) !== 0)
        throw new Error(`unsafe mailbox volume ownership: ${dir}`);
    // The kernel returns a length and an attrreference_t to a kauth_filesec
    // (sys/attr.h and sys/kauth.h). No payload means a successful empty ACL.
    const length = security.readUInt32LE(0);
    const offset = 4 + security.readInt32LE(4);
    const size = security.readUInt32LE(8);
    const unsafe = () => new Error(`unsafe mailbox directory ACL: ${dir}`);
    if (length < 12 || length > security.length || offset < 12 || offset + size !== length)
        throw unsafe();
    if (!size)
        return;
    const acl = security.subarray(offset, length);
    if (size < 44 || acl.readUInt32LE(0) !== 0x012cc16d)
        throw unsafe();
    const count = acl.readUInt32LE(36);
    if (count === 0xffffffff && size === 44)
        return; // KAUTH_FILESEC_NOACL
    if (size !== 44 + count * 24)
        throw unsafe();
    const readOnly = (1 << 1) | (1 << 3) | (1 << 7) | (1 << 9) | (1 << 11) | (1 << 20);
    for (let i = 44; i < size; i += 24) {
        const principal = acl.subarray(i, i + 16);
        const kind = acl.readUInt32LE(i + 16) & 0xf;
        const rights = acl.readUInt32LE(i + 20);
        if (kind === 2)
            continue; // deny
        // Children can inherit read access to project responses. The mailbox must
        // stay private even when its ancestors permit traversal by other accounts.
        const permitted = mailbox ? 0 : readOnly;
        if (kind !== 1 || (!principal.equals(owner) && (rights & ~permitted) !== 0))
            throw unsafe();
    }
}
//# sourceMappingURL=darwin-mailbox.js.map