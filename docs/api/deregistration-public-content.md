# Account deletion: public content

Switch: `chengyin.deregistration.erase-public-content.enabled`, default `false`.
When it is off, account deletion and every read path behave exactly as before.

Code: `AccountPublicContentEraser` (called from `AccountFootprintEraser.erase`, inside the per-account deletion
transaction), `DeletedAuthors` (read-time author masking), `AccountMediaErasureService.PUBLIC_CONTENT_SOURCES` (files).

## What is erased

Every step runs for the deleted account and for every account that was joined into it.
Each step skips if its table is missing; any other error rolls the whole deletion back and marks it FAILED, the same as the other steps.

| Content | After deletion |
| --- | --- |
| Old square posts (`ums_creative_square`) | Text, pictures, files, location and request key cleared, `member_id` null, `status=2`, `del_flag=2`. The row stays because likes, comments and the community projection point to it. |
| Reviews and comments (`ums_comment`) | Text and pictures cleared, `member_id` null, `create_by='account-erased'`. A top-level row that was public stays as a rating shell (see rating rule). The person's replies, and rows that were not public, become `status=2`, `del_flag=2`. |
| Co-op ratings written by the person (`coop_review`) | Comment cleared. `from_id` becomes `-id`. |
| Club posts (`club_post`) | Text and pictures cleared, `author_member_id=0`, unpinned, `del_flag=2`, `hide_lane='ERASED'`. |
| Club post comments (`club_post_comment`) | Text cleared, `member_id=0`, `del_flag=2`. The comment count on the parent post is reduced first. |
| Club post edit history (`club_post_revision`) | Text and pictures cleared, `editor_member_id=0`. |
| Reposts (`club_post_repost`) | Cancelled, and the repost count reduced. |
| Published themes and templates (`cms_topic`, `cms_member_template`, `cms_template_library`) | Kept, because buyers and other themes depend on them. Only the copied login name is cleared. `create_by` is always cleared. `update_by` is cleared only when it equals `create_by`, so staff edits keep their audit trail. |
| Creator card (`creator_profile`) | Name, avatar and bio cleared. |

### Other people's content

Replies by other people to an erased entry belong to those people and stay.

In comment lists, an erased review is not listed. When another person's visible reply points at it, it is returned once as a placeholder: empty text, no author, `deletedPlaceholder: 1`. This is the same way community comment threads show a deleted parent. The field is absent in every other answer.

Comments by other people under an erased club post stay as they are.

### Rating rule

A top-level review that was public when the account was deleted keeps its star rating. It stays in the average and in the review count, without text, picture or author.

Co-op ratings work the same way. The rated person's average and count are unchanged, and the list of ratings no longer shows the row. `from_id` cannot be null and is part of the unique key `(topic_id, from_id, to_id)`. `-id` is unique per row and never a member id, so two deleted accounts rating the same person for the same theme cannot collide.

Rows that were not public at deletion time are not public afterwards either: hidden or deleted reviews, and rows on hold. Their rating does not count.

The person's own replies leave every count.

### Pictures

When the switch is on, `AccountMediaErasureService.collect` also queues the files referenced by these columns, before the rows are cleared:
- `ums_creative_square.contents/pics/file_url`
- `ums_comment.contents/img_arr`
- `club_post.content/images`
- `club_post_comment.content`
- `club_post_revision.content/images`

The existing deletion run then applies its usual checks. A file still referenced by any registered column of any row that stays, for example another member's post, is kept and checked again later.

## Hold rule

An open case is an `audit_task` row for the same item with `status` 0 (pending) or 3 (escalated):

| Table | Case type |
| --- | --- |
| `ums_creative_square` | `SQUARE` |
| `ums_comment` | `COMMENT` |
| `club_post` | `CLUB_POST` |
| `club_post_comment` | `CLUB_POST_COMMENT` |

Such a row is not erased at deletion. It becomes non-public at once (`del_flag=3`; club posts also get `hide_lane='ERASURE_HOLD'`). Its text, pictures and author stay for staff only.

An approval or an "invalid report" decision does not make a held or erased club post or comment public again: `updateClubPost` and `updateClubPostComment` skip those rows. Square posts and reviews stay hidden because their `del_flag` is not 0.

`AccountPublicContentEraser.releaseHeld` runs after every deletion batch in `AccountDeregistrationJob`. It erases held rows whose case is closed, at most 200 rows per table per run, and can be repeated safely. Released rows end up non-public, as described above.

- None of these tables can be appealed (`audit_appeal` covers activities, themes and templates only).
- Legal holds and copyright take-downs exist only for community posts (`community_erasure_job`), so there is nothing to hold here for them.
- `coop_review` has no report, appeal or hold record at all, so co-op ratings are erased at once.

## Author of published themes and templates

When the switch is on, these answers no longer carry a deleted author's member id, login name, real-name "publisher" or avatar:
- theme detail (`/api/topic/info-to-user`, `/info-to-merchant`)
- theme lists (`/list`, `/like_list`, `/list-to-merchant`, club themes)
- template detail (`/api/template/info`, `/myinfo`, the `author-*` variants)
- template home and category pages
- the templates inside activity detail

The nickname reads `已注销用户`, the follow flag is 0, and the publisher summary has no id. Profile pages of deleted accounts already answer "unavailable".

The theme itself, its sale snapshots, payments and settlements are not touched. `topic_sale_snapshot.canonical_json` is immutable and holds ids only, no names.

## What stays

Change nothing here. Each line says what stays and who depends on it.

- `cms_topic`, `cms_activity`: the published theme and its sessions (with the author id). Buyers, registrations, orders and settlements depend on them.
- `cms_member_template`, `cms_template_library`: template content (with the author id). Other themes, nodes and adoption receipts depend on it; the adoption source hash includes `member_id`.
- `cms_topic_template_meta.author`: free text entered by staff. It is not linked to a member.
- `play_team.title`: team names. Teammates' scores and progress depend on them.
- `im_message`, `im_conversation.last_msg_text`: chat history. It belongs to the other party's conversation.
- `club` name, description and logo: owners cannot delete their account while they own a club.
- `merchant_review` (reviews of merchants and the merchant's reply): the merchant's public rating depends on it. It has its own report table.
- `coop_review` rows written about the person by others: they belong to the writers.
- Likes by the person (`club_post_like`, `ums_comment_like`, `ums_creative_square_like`): counters only, no content.
- `ums_crowdfunding.contents`, `cms_beta_game_vote.contents`: votes and pledges tied to campaigns.

## Accounts deleted earlier

Nothing is cleaned for them in this change. This read-only query counts what is left from accounts deleted before:

```sql
SELECT 'ums_creative_square' AS t, COUNT(*) AS n FROM ums_creative_square s JOIN ums_member m ON m.id = s.member_id WHERE m.del_flag = 2
UNION ALL SELECT 'ums_comment', COUNT(*) FROM ums_comment c JOIN ums_member m ON m.id = c.member_id WHERE m.del_flag = 2
UNION ALL SELECT 'coop_review', COUNT(*) FROM coop_review r JOIN ums_member m ON m.id = r.from_id WHERE m.del_flag = 2
UNION ALL SELECT 'club_post', COUNT(*) FROM club_post p JOIN ums_member m ON m.id = p.author_member_id WHERE m.del_flag = 2
UNION ALL SELECT 'club_post_comment', COUNT(*) FROM club_post_comment c JOIN ums_member m ON m.id = c.member_id WHERE m.del_flag = 2
UNION ALL SELECT 'cms_topic_create_by', COUNT(*) FROM cms_topic t JOIN ums_member m ON m.id = t.member_id WHERE m.del_flag = 2 AND t.create_by <> '';
```

`del_flag = 2` also covers accounts that were joined into another account. Those were empty when they were joined, so their counts should be near zero.

## Undo

- Switching off stops new erasures and the read-time masking at once.
- Erased text, pictures and author links cannot come back. The files follow the normal media deletion.
- Held rows that have not been released yet still have their content.
