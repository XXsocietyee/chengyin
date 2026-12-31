package com.chengyinhub.web.service.play;

import com.chengyinhub.business.service.support.AppMediaReferenceGuard;
import com.chengyinhub.business.service.support.SecondRouteOffer;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 只处理本次可读的组图，冻结稿和作者编辑稿仍然保存素材引用。 */
public final class ChapterPictures {
    private ChapterPictures() {}

    static void present(List<Map<String, Object>> chapters, Long topicId, Long memberId, AppMediaReferenceGuard media) {
        if (SecondRouteOffer.isCarol(topicId)) return;
        for (Map<String, Object> chapter : chapters) {
            if (chapter.get("blocks") instanceof List<?> blocks) {
                chapter.put("blocks", project(blocks, memberId, media));
            }
        }
    }

    public static List<Object> project(List<?> blocks, Long memberId, AppMediaReferenceGuard media) {
        List<Object> result = new ArrayList<>(blocks);
        for (int i = 0; i < blocks.size(); i++) {
            if (!(blocks.get(i) instanceof Map<?, ?> block)
                    || !("gallery".equals(block.get("type")) || "dream".equals(block.get("type")))
                    || !(block.get("images") instanceof List<?> images)) continue;
            List<Object> cells = new ArrayList<>(images);
            for (int j = 0; j < images.size(); j++) {
                if (!(images.get(j) instanceof Map<?, ?> image) || !(image.get("url") instanceof String url)
                        || !url.trim().startsWith("media-asset:")) continue;
                String address = "";
                try {
                    if (media != null) address = media.publishedPlayUrl(url.trim(), memberId);
                } catch (RuntimeException unavailable) {
                    // 单张暂时无法签名时保留格位，其余照片照常显示。
                }
                Map<Object, Object> cell = new LinkedHashMap<>(image);
                boolean missing = address == null || address.isBlank() || address.startsWith("media-asset:");
                cell.put("url", missing ? "" : address);
                if (missing) cell.put("unavailable", true);
                cells.set(j, cell);
            }
            Map<Object, Object> shown = new LinkedHashMap<>(block);
            shown.put("images", cells);
            result.set(i, shown);
        }
        return result;
    }
}
