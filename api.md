# 百度脑图 API

## 获取根目录

URL: https://naotu.baidu.com/bos/get_root_dir

Method: POST

formData: csrf_token=da32ab837974762e381266284400c99e

{
    "errno": 0,
    "msg": "ok",
    "data": {
        "file_guid": "73bfd7dece9ddfe1925ae2d78d37f8a3",
        "file_name": "root",
        "ext_name": "",
        "parent_guid": "0",
        "file_type": "directory",
        "share_type": "private",
        "owner_id": "2013834254",
        "creater_id": "2013834254",
        "creater_name": "\u884c***\u6770",
        "create_time": "2025-12-19 09:59:18",
        "is_deleted": "0",
        "deleted_time": null,
        "is_removed": "0",
        "removed_time": null,
        "last_modified_time": "2025-12-19 09:59:18",
        "last_modified_user": "2013834254",
        "size": "0",
        "version": "0",
        "bos_guid": null
    }
}

## 列出目录内容

URL: https://naotu.baidu.com/bos/ls

Method: POST

Form Data:
- dirGuid: 73bfd7dece9ddfe1925ae2d78d37f8a3
- csrf_token: da32ab837974762e381266284400c99e

{
    "errno": 0,
    "msg": "ok",
    "data": [
        {
            "file_guid": "58f0306bade990123fbd30547bc6dacf",
            "file_name": "\u65b0\u5efa123\u8111\u56fe",
            "ext_name": ".km",
            "parent_guid": "73bfd7dece9ddfe1925ae2d78d37f8a3",
            "file_type": "file",
            "create_time": "2025-12-19 09:59:43",
            "deleted_time": null,
            "last_modified_time": "2025-12-19 10:15:58",
            "size": 160
        },
        {
            "file_guid": "82e20fdb157c08c39b5b8d34bb459f09",
            "file_name": "\u65b0\u5efa\u6587\u4ef6\u5939",
            "ext_name": "",
            "parent_guid": "73bfd7dece9ddfe1925ae2d78d37f8a3",
            "file_type": "directory",
            "create_time": "2025-12-19 11:44:13",
            "deleted_time": null,
            "last_modified_time": "2025-12-19 11:44:13",
            "size": 0
        }
    ]
}

## 获取文件信息

URL: https://naotu.baidu.com/bos/file_info

Method: POST

fileGuid=58f0306bade990123fbd30547bc6dacf&csrf_token=da32ab837974762e381266284400c99e

{
    "errno": 0,
    "msg": "ok",
    "data": {
        "file_guid": "82e20fdb157c08c39b5b8d34bb459f09",
        "file_name": "\u65b0\u5efa\u6587\u4ef6\u5939",
        "ext_name": "",
        "parent_guid": "73bfd7dece9ddfe1925ae2d78d37f8a3",
        "file_type": "directory",
        "share_type": "private",
        "owner_id": "2013834254",
        "creater_id": "2013834254",
        "creater_name": "\u884c***\u6770",
        "create_time": "2025-12-19 11:44:13",
        "is_deleted": "0",
        "deleted_time": null,
        "is_removed": "0",
        "removed_time": null,
        "last_modified_time": "2025-12-19 11:44:13",
        "last_modified_user": "2013834254",
        "size": "0",
        "version": "0",
        "bos_guid": null
    }
}


## 打开脑图

URL: https://naotu.baidu.com/bos/open

Method: POST

Form Data:
- fileGuid: 58f0306bade990123fbd30547bc6dacf
- csrf_token: da32ab837974762e381266284400c99e

{
    "errno": 0,
    "msg": "ok",
    "data": {
        "content": "{\"root\":{\"data\":{\"id\":\"d5f3a0250743\",\"created\":1766109583,\"text\":\"\u65b0\u5efa123\u8111\u56fe\"},\"children\":[]},\"template\":\"default\",\"theme\":\"fresh-blue\",\"version\":\"1.4.43\"}",
        "file_guid": "58f0306bade990123fbd30547bc6dacf",
        "file_name": "\u6839\u8111\u56fe1",
        "ext_name": ".km",
        "parent_guid": "73bfd7dece9ddfe1925ae2d78d37f8a3",
        "file_type": "file",
        "share_type": "private",
        "owner_id": "2013834254",
        "creater_id": "2013834254",
        "creater_name": "\u884c***\u6770",
        "create_time": "2025-12-19 09:59:43",
        "is_deleted": "0",
        "deleted_time": null,
        "is_removed": "0",
        "removed_time": null,
        "last_modified_time": "2025-12-19 11:54:05",
        "last_modified_user": "2013834254",
        "size": "160",
        "version": "0",
        "bos_guid": "58f0306bade990123fbd30547bc6dacf"
    }
}

## 下载脑图

URL: https://naotu.baidu.com/home/download

Method: POST

Form Data(KV):
- content: %7B%22root%22%3A%7B%22data%22%3A%7B%22id%22%3A%22d5f3a0250743%22%2C%22created%22%3A1766109583%2C%22text%22%3A%22%E6%96%B0%E5%BB%BA123%E8%84%91%E5%9B%BE%22%7D%2C%22children%22%3A%5B%5D%7D%2C%22template%22%3A%22default%22%2C%22theme%22%3A%22fresh-blue%22%2C%22version%22%3A%221.4.43%22%7D
- type: text
- filename: %E6%A0%B9%E8%84%91%E5%9B%BE1.km
- csrf_token: da32ab837974762e381266284400c99e
- stamp: 1cazlwqwac9s

Form Data(md):
- content: %23+%E6%96%B0%E5%BB%BA123%E8%84%91%E5%9B%BE%0D%0A
- type: text
- filename: %E6%A0%B9%E8%84%91%E5%9B%BE1.md
- csrf_token: da32ab837974762e381266284400c99e
- stamp: 1cazm1cd024g



## 导出脑图（xmind格式）

URL: https://naotu.baidu.com/home/export

Method: POST

Form Data:
- filename: %E6%A0%B9%E8%84%91%E5%9B%BE1.xmind
- type: xmind
- data: %7B%22data%22%3A%7B%22id%22%3A%22d5f3a0250743%22%2C%22created%22%3A1766109583%2C%22text%22%3A%22%E6%96%B0%E5%BB%BA123%E8%84%91%E5%9B%BE%22%7D%2C%22children%22%3A%5B%5D%7D
- download: 1
- csrf_token: da32ab837974762e381266284400c99e



