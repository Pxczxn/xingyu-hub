-- V073: 系列封面字段
SET NAMES utf8mb4;

ALTER TABLE `series`
  ADD COLUMN `cover_url` varchar(512) DEFAULT NULL COMMENT '系列封面地址' AFTER `category`;
