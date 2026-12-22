package com.chengyinhub.web.task;

import com.chengyinhub.business.service.support.armodel.ArModelImportService;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * AR 模型转换任务(业主 12-19 #51)。sys_job:invokeTarget = arModelConvertTask.run(),
 * 登记见 migration_20261219_ar_model_import.sql(默认暂停;运维配置 chengyin.ar-model.converter.* 后再启用)。
 */
@Component("arModelConvertTask")
public class ArModelConvertTask {
    private static final Logger logger = LoggerFactory.getLogger(ArModelConvertTask.class);

    @Autowired
    private ArModelImportService service;

    public void run() {
        try {
            Map<String, Integer> result = service.processPending(20);
            logger.info("AR 模型转换扫描完成 {}", result);
        } catch (Exception e) {
            logger.error("AR 模型转换扫描失败", e);
        }
    }
}
