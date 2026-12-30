<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Warehouse data foundation
- Keep validation and backup merge rules in `src/lib/product-data.ts` and their tests in `src/test/`; shared rules must not depend on route rendering.
- Restore backups additively, preserving unknown legacy product fields and existing records; restoration must never overwrite warehouse work.
