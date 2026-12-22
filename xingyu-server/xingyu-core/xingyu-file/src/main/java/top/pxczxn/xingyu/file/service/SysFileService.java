package top.pxczxn.xingyu.file.service;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import top.pxczxn.xingyu.file.community.CommunityFileUploadCommand;
import top.pxczxn.xingyu.file.community.CommunityUploadedFileView;
import top.pxczxn.xingyu.file.entity.SysFile;
import org.springframework.web.multipart.MultipartFile;

/**
 * 文件服务接口
 */
public interface SysFileService {

    /**
     * 分页查询文件列表
     */
    Page<SysFile> page(Integer page, Integer pageSize, String originalName, String fileType);

    /**
     * 分页查询文件列表（支持分组和类型过滤）
     * @param page 页码
     * @param pageSize 每页数量
     * @param groupId 分组ID（null表示查询未分组，-1表示查询全部）
     * @param fileCategory 文件类别（image/video/other）
     * @param originalName 文件名搜索
     */
    Page<SysFile> pageByGroup(Integer page, Integer pageSize, Long groupId, String fileCategory, String originalName);

    /**
     * 上传文件
     */
    SysFile upload(MultipartFile file, String path);

    /**
     * 上传文件到指定分组
     */
    SysFile upload(MultipartFile file, String path, Long groupId);

    /**
     * 上传文件并指定创建者（社区等非 StpUtil 登录场景）
     */
    SysFile upload(MultipartFile file, String path, Long groupId, String createBy);

    /**
     * 上传图片
     */
    SysFile uploadImage(MultipartFile file);

    /**
     * 上传公开图片资产（如站点 Logo），返回免登录可访问的 /api/v1/media/public/{id} 地址。
     */
    SysFile uploadPublicImage(MultipartFile file, String category);

    /**
     * 获取文件详情
     */
    SysFile getById(Long id);

    /**
     * 获取文件字节
     */
    byte[] getFileBytes(Long id);

    /**
     * 社区统一上传（按用途生成 Object Key，写入元数据）。
     */
    CommunityUploadedFileView uploadCommunity(MultipartFile file, CommunityFileUploadCommand command);

    /**
     * 公开媒体访问 URL（根相对路径）。
     */
    String publicMediaUrl(long fileId);

    /**
     * 将指定文件从私有提升为公开（校验所有者），用于文章发布等场景。
     */
    void promoteCommunityFileToPublic(long fileId, String expectedOwnerUserId);

    /**
     * 将文本中的私有媒体 URL 提升为公开，并替换为 public URL。
     */
    String promotePrivateMediaInText(String text, String expectedOwnerUserId);

    /**
     * 若 coverUrl 指向私有媒体，则提升并返回新的 public URL。
     */
    String promotePrivateMediaUrl(String url, String expectedOwnerUserId);

    /**
     * 删除文件
     */
    void delete(Long id);

    /**
     * 批量删除文件
     */
    void deleteBatch(Long[] ids);

    /**
     * 移动文件到分组
     */
    void moveToGroup(Long[] fileIds, Long groupId);

    /**
     * 重命名文件
     */
    void rename(Long id, String newName);
}
